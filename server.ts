import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { apiRateLimiter, logSafeServerEvent, securityHeadersMiddleware } from './src/server/security.ts';
import {
  analyzeFamilyQuestion,
  extractDocumentStaging,
  probeGemmaLocalRuntime,
} from './src/server/aiGateway.ts';
import {
  INITIAL_DOCUMENTS,
  INITIAL_LABS,
  INITIAL_MEDICATIONS,
  INITIAL_MEMBERS,
  INITIAL_TIMELINE,
} from './src/data/demoFamily.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const AskRequestSchema = z.object({
  question: z.string().trim().min(2).max(400),
  preferredMemberId: z.string().max(64).optional(),
  context: z
    .object({
      members: z.array(z.any()),
      medications: z.array(z.any()),
      documents: z.array(z.any()),
      labs: z.array(z.any()),
      timeline: z.array(z.any()),
    })
    .optional(),
});

const ExtractRequestSchema = z
  .object({
    rawText: z.string().trim().max(8000).optional(),
    memberName: z.string().trim().min(1).max(120),
    documentType: z.enum(['prescription', 'lab_report', 'visit_note', 'discharge_summary', 'manual_note']),
    fileData: z
      .object({
        mimeType: z.enum(['application/pdf', 'image/jpeg', 'image/png']),
        base64: z.string().min(16).max(5_600_000),
      })
      .optional(),
  })
  .refine((data) => (data.rawText && data.rawText.length >= 4) || Boolean(data.fileData), {
    message: 'Provide clinical text or an uploaded PDF/image document.',
  });

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.disable('x-powered-by');
  app.use(securityHeadersMiddleware);
  app.use(express.json({ limit: '6mb' }));

  app.get('/api/health', async (_req, res) => {
    const runtime = await probeGemmaLocalRuntime();
    res.json({
      status: 'ok',
      service: 'aura-health-gemma4-gateway',
      ...runtime,
    });
  });

  app.post('/api/ask', apiRateLimiter(45, 60_000), async (req, res) => {
    const parsed = AskRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      logSafeServerEvent('api_ask_validation', 'blocked', 'invalid_payload');
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please enter a valid question between 2 and 400 characters.',
        },
      });
      return;
    }

    const familyContext = parsed.data.context || {
      members: INITIAL_MEMBERS,
      medications: INITIAL_MEDICATIONS,
      documents: INITIAL_DOCUMENTS,
      labs: INITIAL_LABS,
      timeline: INITIAL_TIMELINE,
    };

    try {
      const result = await analyzeFamilyQuestion(
        parsed.data.question,
        familyContext as typeof familyContext,
        parsed.data.preferredMemberId
      );
      res.json(result);
    } catch {
      logSafeServerEvent('api_ask_error', 'blocked', 'internal_error');
      res.status(500).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Unable to process question safely right now.',
        },
      });
    }
  });

  app.post('/api/extract', apiRateLimiter(25, 60_000), async (req, res) => {
    const parsed = ExtractRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      logSafeServerEvent('api_extract_validation', 'blocked', 'invalid_payload');
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Please provide clinical text or upload a supported PDF, JPG, or PNG document.',
        },
      });
      return;
    }

    try {
      const extraction = await extractDocumentStaging(
        parsed.data.rawText || '',
        parsed.data.memberName,
        parsed.data.documentType,
        parsed.data.fileData
      );
      res.json(extraction);
    } catch {
      logSafeServerEvent('api_extract_error', 'blocked', 'internal_error');
      res.status(500).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Unable to extract document fields right now.',
        },
      });
    }
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`AURA Health server listening on http://0.0.0.0:${port}`);
  });
}

startServer();

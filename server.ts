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
  createPresignedUploadTicket,
  generateAuthorizedUploadTicket,
  confirmDirectUploadTicket,
  generateAuthorizedDownloadUrl,
  validateFileMagicBytes,
  validateStorageKey,
  StorageValidationError,
  mapConfirmationErrorToHttp,
  MAX_DOCUMENT_SIZE_BYTES,
  PERMITTED_DOCUMENT_MIMES,
} from './src/server/storageTicketService.ts';
import {
  extractBearerToken,
  authenticateSupabaseToken,
  AuthenticationError,
  AuthorizationError,
  type SessionUser,
} from './src/server/auth.ts';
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
    documentType: z.enum([
      'prescription',
      'lab_report',
      'visit_note',
      'discharge_summary',
      'manual_note',
      'medicine_packaging',
    ]),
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

const UploadUrlRequestSchema = z.object({
  patientId: z.string().trim().min(1).max(64),
  familyId: z.string().trim().min(1).max(64).optional(),
  filename: z.string().trim().min(1).max(255),
  mimeType: z.enum(PERMITTED_DOCUMENT_MIMES),
  sizeBytes: z.number().int().min(1).max(MAX_DOCUMENT_SIZE_BYTES),
  documentType: z.string().trim().min(1).max(64).default('unknown'),
});

const ConfirmUploadRequestSchema = z.object({
  documentId: z.string().uuid(),
  sizeBytes: z.number().int().min(1).max(MAX_DOCUMENT_SIZE_BYTES).optional(),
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

  // Storage Route: Request presigned direct upload ticket (SEC-AURA-02 Remediated)
  app.post('/api/documents/upload-url', apiRateLimiter(20, 60_000), async (req, res) => {
    const authHeader = req.headers.authorization || (req.headers.Authorization as string | undefined);

    // 1. Authenticate JWT Bearer Token (SEC-AURA-02: Zero trust for client claims)
    let user: SessionUser;
    try {
      const token = extractBearerToken(authHeader);
      user = await authenticateSupabaseToken(token);
    } catch (err: any) {
      const code = err instanceof AuthenticationError ? err.code : 'UNAUTHORIZED';
      logSafeServerEvent('api_upload_url_auth', 'blocked', code);
      res.status(401).json({
        error: {
          code,
          message: err.message || 'Authentication required: A valid Bearer token must be provided.',
        },
      });
      return;
    }

    // 2. Validate request payload structure
    const parsed = UploadUrlRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      logSafeServerEvent('api_upload_url_validation', 'blocked', 'invalid_payload');
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid upload request. Please provide valid patientId, filename, permitted mimeType, and sizeBytes.',
        },
      });
      return;
    }

    // 3. Authorize family/patient and issue upload ticket with trusted user identity
    try {
      const { ticket, uploadUrl } = await generateAuthorizedUploadTicket({
        user,
        familyId: parsed.data.familyId,
        patientId: parsed.data.patientId,
        filename: parsed.data.filename,
        mimeType: parsed.data.mimeType,
        sizeBytes: parsed.data.sizeBytes,
        documentType: parsed.data.documentType,
      });

      logSafeServerEvent('api_upload_url', 'ok', ticket.mimeType);
      res.json({
        data: {
          documentId: ticket.documentId,
          uploadUrl,
          storageKey: ticket.storageKey,
          expiresAt: ticket.expiresAt,
        },
      });
    } catch (err: any) {
      if (err instanceof AuthorizationError) {
        logSafeServerEvent('api_upload_url_authz', 'blocked', 'forbidden');
        res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: err.message || 'Access denied: You do not have permission to upload documents for this family.',
          },
        });
        return;
      }

      if (err instanceof StorageValidationError) {
        logSafeServerEvent('api_upload_url_validation', 'blocked', 'validation_error');
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: err.message || 'Invalid upload parameters.',
          },
        });
        return;
      }

      logSafeServerEvent('api_upload_url_error', 'blocked', 'internal_error');
      res.status(500).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: err.message || 'Unable to create upload authorization ticket.',
        },
      });
    }
  });

  // Storage Route: Confirm uploaded document (SEC-AURA-03 Remediated)
  app.post('/api/documents/confirm-upload', apiRateLimiter(20, 60_000), async (req, res) => {
    const authHeader = req.headers.authorization || (req.headers.Authorization as string | undefined);

    // 1. Mandatory Bearer Authentication (Fail Closed)
    let user: SessionUser;
    let token: string;
    try {
      token = extractBearerToken(authHeader);
      user = await authenticateSupabaseToken(token);
    } catch (err: any) {
      const code = err instanceof AuthenticationError ? err.code : 'UNAUTHORIZED';
      logSafeServerEvent('api_confirm_upload_auth', 'blocked', code);
      res.status(401).json({
        error: {
          code,
          message: err.message || 'Authentication required: A valid Bearer token must be provided.',
        },
      });
      return;
    }

    // 2. Validate request payload structure
    const parsed = ConfirmUploadRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      logSafeServerEvent('api_confirm_upload_validation', 'blocked', 'invalid_payload');
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Valid documentId UUID is required to confirm upload.',
        },
      });
      return;
    }

    // 3. Confirm upload with caller credentials & user-scoped RPC
    try {
      const result = await confirmDirectUploadTicket({
        documentId: parsed.data.documentId,
        sizeBytes: parsed.data.sizeBytes,
        user,
        token,
      });

      logSafeServerEvent('api_confirm_upload', 'ok', result.status);
      res.json({ data: result });
    } catch (err: any) {
      const mapped = mapConfirmationErrorToHttp(err);
      logSafeServerEvent('api_confirm_upload_error', 'blocked', mapped.code);
      res.status(mapped.status).json({
        error: {
          code: mapped.code,
          message: mapped.message,
        },
      });
    }
  });

  // Storage Route: Generate authorized short-lived download URL (SEC-01 & SEC-02)
  app.get('/api/documents/signed-url', apiRateLimiter(40, 60_000), async (req, res) => {
    const authHeader = req.headers.authorization || (req.headers.Authorization as string | undefined);
    const documentId = typeof req.query.documentId === 'string' ? req.query.documentId.trim() : undefined;
    const storageKey = typeof req.query.storageKey === 'string' ? req.query.storageKey.trim() : undefined;

    // 1. Authenticate JWT Bearer Token (SEC-01: Zero trust for client claims)
    let user: SessionUser;
    try {
      const token = extractBearerToken(authHeader);
      user = await authenticateSupabaseToken(token);
    } catch (err: any) {
      const code = err instanceof AuthenticationError ? err.code : 'UNAUTHORIZED';
      logSafeServerEvent('api_signed_url_auth', 'blocked', code);
      res.status(401).json({
        error: {
          code,
          message: err.message || 'Authentication required: A valid Bearer token must be provided.',
        },
      });
      return;
    }

    // 2. Validate parameter presence and structure (SEC-02)
    if (!documentId && !storageKey) {
      logSafeServerEvent('api_signed_url_validation', 'blocked', 'missing_params');
      res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Either documentId or storageKey query parameter is required.',
        },
      });
      return;
    }

    // 3. Resolve authoritative document, verify family membership, and issue short-lived signed URL
    try {
      const result = await generateAuthorizedDownloadUrl({
        user,
        documentId,
        storageKey,
      });

      logSafeServerEvent('api_signed_url', 'ok', 'authorized');
      res.json({ data: result });
    } catch (err: any) {
      if (err instanceof AuthorizationError) {
        logSafeServerEvent('api_signed_url_authz', 'blocked', 'forbidden');
        res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'Access denied: You do not have permission to access this document.',
          },
        });
        return;
      }

      if (err instanceof StorageValidationError) {
        logSafeServerEvent('api_signed_url_validation', 'blocked', 'invalid_key');
        res.status(400).json({
          error: {
            code: 'VALIDATION_ERROR',
            message: err.message || 'Invalid storage key or parameter structure.',
          },
        });
        return;
      }

      if (err.message?.includes('not found') || err.code === 'NOT_FOUND') {
        logSafeServerEvent('api_signed_url_lookup', 'blocked', 'not_found');
        res.status(404).json({
          error: {
            code: 'NOT_FOUND',
            message: 'Document record not found.',
          },
        });
        return;
      }

      logSafeServerEvent('api_signed_url_error', 'blocked', 'internal_error');
      res.status(500).json({
        error: {
          code: 'INTERNAL_ERROR',
          message: 'Unable to generate signed download URL.',
        },
      });
    }
  });

  // Mock Upload Handler (Supports offline dev / synthetic testing directly in browser)
  app.put('/api/storage/mock-upload/:key(*)', express.raw({ type: '*/*', limit: '10mb' }), (req, res) => {
    const key = req.params.key;
    const body = req.body;
    if (body && Buffer.isBuffer(body) && body.length > 0) {
      // Magic bytes check for simulated uploads
      const isPdf = validateFileMagicBytes(body, 'application/pdf');
      const isJpg = validateFileMagicBytes(body, 'image/jpeg');
      const isPng = validateFileMagicBytes(body, 'image/png');
      if (!isPdf && !isJpg && !isPng) {
        res.status(400).json({ error: 'Invalid file signature (magic bytes mismatch)' });
        return;
      }
    }
    logSafeServerEvent('api_mock_upload', 'ok', key);
    res.status(200).send('OK');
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

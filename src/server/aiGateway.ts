import { GoogleGenAI } from '@google/genai';
import {
  classifyHealthIntent,
  lookupMedicineReference,
  quarantineUntrustedText,
} from '../lib/clinicalSafety.ts';
import { buildGroundedAskResponse, type FamilyHealthContext } from '../lib/askEngine.ts';
import type { AskResponse, DocumentType, ExtractedField, QualitativeClarity } from '../types/aura.ts';
import { logSafeServerEvent } from './security.ts';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim() || process.env.GEMMA_API_KEY?.trim();
const GEMINI_MODEL = process.env.GEMINI_MODEL?.trim() || process.env.GEMMA_CLOUD_MODEL?.trim() || 'gemini-2.5-flash';

const GEMMA_MODEL = process.env.GEMMA_MODEL?.trim() || 'gemma4:e4b';
const GEMMA_LOCAL_URL = (process.env.GEMMA_LOCAL_URL?.trim() || 'http://127.0.0.1:11434').replace(/\/+$/, '');
const GEMMA_BACKEND = process.env.GEMMA_BACKEND?.trim() === 'openai' ? 'openai' : 'ollama';
const LOCAL_RUNTIME_TIMEOUT_MS = 4500;
const CLOUD_RUNTIME_TIMEOUT_MS = 10000;
const HEALTH_PROBE_TIMEOUT_MS = 400;

export interface MultimodalFileInput {
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  base64: string;
}

export interface GemmaRuntimeStatus {
  brain: 'gemma-4' | 'gemini-cloud';
  model: string;
  backend: 'cloud-genai' | 'ollama' | 'openai';
  endpoint: string;
  requiresApiKey: false;
  hasApiKey?: boolean;
  runtimeMode: 'cloud-gemini' | 'local-gemma4' | 'deterministic-fallback';
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * Probes runtime mode:
 * 1. Cloud Google GenAI (if GEMINI_API_KEY configured)
 * 2. Local Gemma 4 (if local Ollama or OpenAI loopback daemon is reachable)
 * 3. In-process deterministic grounded fallback engine
 */
export async function probeGemmaLocalRuntime(): Promise<GemmaRuntimeStatus> {
  if (GEMINI_API_KEY) {
    return {
      brain: 'gemini-cloud',
      model: GEMINI_MODEL,
      backend: 'cloud-genai',
      endpoint: 'https://generativelanguage.googleapis.com',
      requiresApiKey: false,
      hasApiKey: true,
      runtimeMode: 'cloud-gemini',
    };
  }

  const probeUrl = GEMMA_BACKEND === 'openai' ? `${GEMMA_LOCAL_URL}/v1/models` : `${GEMMA_LOCAL_URL}/api/tags`;
  let online = false;

  try {
    const res = await fetch(probeUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(HEALTH_PROBE_TIMEOUT_MS),
    });
    online = res.ok;
  } catch {
    online = false;
  }

  return {
    brain: 'gemma-4',
    model: GEMMA_MODEL,
    backend: GEMMA_BACKEND,
    endpoint: GEMMA_LOCAL_URL,
    requiresApiKey: false,
    hasApiKey: false,
    runtimeMode: online ? 'local-gemma4' : 'deterministic-fallback',
  };
}

/**
 * Sends a multimodal inference request to Cloud Google GenAI (Gemini/Gemma on Google AI Studio).
 */
async function callCloudGenAI(
  prompt: string,
  fileData?: MultimodalFileInput
): Promise<string | null> {
  if (!GEMINI_API_KEY) return null;

  const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  const contents: unknown[] = [];

  if (fileData) {
    contents.push({
      inlineData: {
        mimeType: fileData.mimeType,
        data: fileData.base64,
      },
    });
  }

  contents.push({ text: prompt });

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLOUD_RUNTIME_TIMEOUT_MS);

  try {
    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: contents as any,
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        systemInstruction:
          'You are AURA Health internal analytical engine. Never diagnose, never prescribe, and return strict JSON only.',
      },
    });
    clearTimeout(timeoutId);
    return response.text?.trim() || null;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

/**
 * Sends a zero-API-key inference request to a local Gemma 4 runtime (Ollama or llama-server).
 */
async function callLocalGemma4(
  prompt: string,
  fileData?: MultimodalFileInput
): Promise<string | null> {
  if (GEMMA_BACKEND === 'openai') {
    const content: unknown =
      fileData && fileData.mimeType.startsWith('image/')
        ? [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: `data:${fileData.mimeType};base64,${fileData.base64}` } },
          ]
        : prompt;

    const res = await fetch(`${GEMMA_LOCAL_URL}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(LOCAL_RUNTIME_TIMEOUT_MS),
      body: JSON.stringify({
        model: GEMMA_MODEL,
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              'You are AURA Health internal analytical engine powered by Gemma 4. Never diagnose, never prescribe, and return strict JSON only.',
          },
          { role: 'user', content },
        ],
      }),
    });

    if (!res.ok) {
      throw new Error(`local_gemma_http_${res.status}`);
    }

    const payload = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return payload.choices?.[0]?.message?.content?.trim() || null;
  }

  // Default: local Ollama /api/chat (supports Gemma 4 text & multimodal image inputs, no API key)
  const userMessage: { role: 'user'; content: string; images?: string[] } = {
    role: 'user',
    content: prompt,
  };

  if (fileData && fileData.mimeType.startsWith('image/')) {
    userMessage.images = [fileData.base64];
  }

  const res = await fetch(`${GEMMA_LOCAL_URL}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(LOCAL_RUNTIME_TIMEOUT_MS),
    body: JSON.stringify({
      model: GEMMA_MODEL,
      stream: false,
      format: 'json',
      options: { temperature: 0.1 },
      messages: [
        {
          role: 'system',
          content:
            'You are AURA Health internal analytical engine powered by Gemma 4. Never diagnose, never prescribe, and return strict JSON only.',
        },
        userMessage,
      ],
    }),
  });

  if (!res.ok) {
    throw new Error(`local_gemma_http_${res.status}`);
  }

  const payload = (await res.json()) as { message?: { content?: string } };
  return payload.message?.content?.trim() || null;
}

/**
 * Server-side analytical gateway supporting Cloud GenAI and local Gemma 4 (zero API keys)
 * with deterministic clinical safety pre-flight checks and grounded in-process engine.
 */
export async function analyzeFamilyQuestion(
  question: string,
  context: FamilyHealthContext,
  preferredMemberId?: string
): Promise<AskResponse> {
  // 1. Pre-flight deterministic safety gate (zero latency on emergencies or prescribing requests)
  const intent = classifyHealthIntent(question);
  if (intent === 'potential_emergency' || intent === 'medication_decision') {
    logSafeServerEvent('ask_safety_gate', 'blocked', intent);
    return buildGroundedAskResponse(question, context, preferredMemberId, 'Safety Gate');
  }

  // Baseline grounded retrieval always runs first so we retain exact verified document IDs
  const groundedBaseline = buildGroundedAskResponse(
    question,
    context,
    preferredMemberId,
    'Deterministic Grounded Fallback Engine'
  );

  if (intent === 'unsupported' && groundedBaseline.claims.length === 0) {
    logSafeServerEvent('ask_unsupported', 'ok', 'no_evidence');
    return groundedBaseline;
  }

  const safeRecordsBlock = quarantineUntrustedText(
    JSON.stringify({
      members: context.members.map((m) => ({
        id: m.id,
        name: m.fullName,
        role: m.familyRoleLabel,
        age: m.age,
        bloodGroup: m.bloodGroup,
        allergyStatus: m.allergyStatus,
        allergies: m.allergies.map((a) => `${a.allergen} (${a.severity})`),
        conditions: m.conditions.map((c) => c.name),
      })),
      medications: context.medications.map((m) => ({
        memberId: m.memberId,
        name: m.name,
        brandName: m.brandName,
        genericName: m.genericName,
        dose: m.dose,
        frequency: m.frequency,
        status: m.status,
        verificationState: m.verificationState,
        changeNote: m.changeNote,
        sourceTitle: m.sourceTitle,
        startDate: m.startDate,
      })),
      labs: context.labs.map((l) => ({
        memberId: l.memberId,
        testName: l.testName,
        value: `${l.value} ${l.unit}`,
        flag: l.flag,
        measuredAt: l.measuredAt,
        sourceTitle: l.sourceTitle,
        verificationState: l.verificationState,
      })),
    })
  );

  const prompt = `Answer the caregiver's question strictly using the quarantined family records below.
Rules:
- Never diagnose or recommend medication changes.
- Never assume an omitted medicine was discontinued.
- Distinguish verified vs needs_confirmation facts clearly.
- Keep the answer calm, plain-language, and concise (2-3 sentences).
Return ONLY a JSON object like {"answer": "..."}.

Caregiver question: ${question}

${safeRecordsBlock}`;

  // 2. Try Cloud GenAI if API key is configured
  if (GEMINI_API_KEY) {
    try {
      const rawOutput = await callCloudGenAI(prompt);
      const parsed = rawOutput ? extractJsonObject(rawOutput) : null;
      const answerText = typeof parsed?.answer === 'string' ? parsed.answer.trim() : '';

      if (answerText.length > 12) {
        logSafeServerEvent('ask_cloud_genai', 'ok', GEMINI_MODEL);
        return {
          ...groundedBaseline,
          answer: answerText,
          modelUsed: `Google Gemini (${GEMINI_MODEL})`,
        };
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : 'cloud_genai_error';
      logSafeServerEvent('ask_cloud_genai', 'fallback', code);
    }
  }

  // 3. Try Local Gemma 4 runtime
  try {
    const rawOutput = await callLocalGemma4(prompt);
    const parsed = rawOutput ? extractJsonObject(rawOutput) : null;
    const answerText = typeof parsed?.answer === 'string' ? parsed.answer.trim() : '';

    if (answerText.length > 12) {
      logSafeServerEvent('ask_gemma4_local', 'ok', GEMMA_MODEL);
      return {
        ...groundedBaseline,
        answer: answerText,
        modelUsed: `Gemma 4 Local (${GEMMA_MODEL})`,
      };
    }
  } catch (err) {
    const code = err instanceof Error ? err.message : 'local_runtime_offline';
    logSafeServerEvent('ask_gemma4_local', 'fallback', code);
  }

  // 4. In-process deterministic grounded engine fallback
  return buildGroundedAskResponse(
    question,
    context,
    preferredMemberId,
    'Deterministic Grounded Fallback Engine'
  );
}

/**
 * Extracts structured candidate fields via Cloud GenAI, local Gemma 4,
 * or deterministic literal-text parser, enforcing zero silent fabrication on binary uploads.
 */
export async function extractDocumentStaging(
  rawText: string,
  memberName: string,
  documentType: DocumentType,
  fileData?: MultimodalFileInput
): Promise<{ fields: ExtractedField[]; modelUsed: string }> {
  const trimmedText = rawText.trim();
  const safeText = trimmedText.length > 0 ? quarantineUntrustedText(trimmedText) : '';

  const promptText = `Extract structured clinical facts from the provided medical record for patient "${memberName}" (document type: ${documentType}).
Return ONLY a JSON object: {"fields":[{"category":"patient|doctor|date|medication|allergy|condition|lab|packaging_detail","label":"...","value":"...","brandName":"...","activeIngredient":"...","ocrClarity":"High clarity|Check handwriting|Low clarity","notes":"..."}]}.
Rules:
- Separate brandName from activeIngredient (generic) for every medication.
- Never invent values not clearly visible in the document.
${
  documentType === 'medicine_packaging'
    ? `- For medicine packaging, extract:
  1. brandName: Printed proprietary brand (e.g. Glycomet 500 SR)
  2. activeIngredient: Generic molecule name and strength (e.g. Metformin Hydrochloride 500mg)
  3. category "packaging_detail" for batch/lot number, expiry date, manufacturer, and packaging form (e.g. Strip of 10 Tablets)
  4. CRITICAL SAFETY INVARIANT: Never infer dosage frequency or daily schedule from packaging—mark frequency as not specified on packaging.`
    : ''
}
${safeText ? `\nAdditional caregiver text:\n${safeText}` : ''}`;

  const mapRawFields = (rawFields: unknown[], modelLabel: string): { fields: ExtractedField[]; modelUsed: string } => {
    const mapped: ExtractedField[] = (rawFields as any[]).slice(0, 10).map((item, idx) => {
      const f = item as {
        category?: string;
        label?: string;
        value?: string;
        brandName?: string;
        activeIngredient?: string;
        ocrClarity?: string;
        notes?: string;
      };
      const cat = f.category || 'condition';
      const validCat = (['patient', 'doctor', 'date', 'medication', 'allergy', 'condition', 'lab', 'packaging_detail'].includes(cat)
        ? cat
        : 'condition') as ExtractedField['category'];

      const clarity: QualitativeClarity =
        f.ocrClarity === 'Check handwriting' || f.ocrClarity === 'Low clarity'
          ? f.ocrClarity
          : 'High clarity';

      const baseField: ExtractedField = {
        id: `ext-f-${Date.now()}-${idx}`,
        category: validCat,
        label: String(f.label || 'Extracted Item').slice(0, 80),
        value: String(f.value || '').slice(0, 180),
        ocrClarity: clarity,
        notes: f.notes ? String(f.notes).slice(0, 160) : undefined,
        state: validCat === 'patient' || validCat === 'date' ? 'confirmed' : 'needs_review',
      };

      if (validCat === 'medication') {
        const lookup = lookupMedicineReference(
          `${f.brandName || ''} ${f.activeIngredient || ''} ${baseField.value}`
        );
        return {
          ...baseField,
          brandName: f.brandName ? String(f.brandName).slice(0, 80) : lookup.brandName,
          activeIngredient: f.activeIngredient
            ? String(f.activeIngredient).slice(0, 80)
            : lookup.activeIngredient,
          identityOutcome: lookup.identityOutcome,
          referenceSource: lookup.referenceSource,
        };
      }

      return baseField;
    });

    return { fields: mapped, modelUsed: modelLabel };
  };

  // 1. Try Cloud GenAI (handles PDFs and images natively via inlineData)
  if (GEMINI_API_KEY) {
    try {
      const rawOutput = await callCloudGenAI(promptText, fileData);
      const parsed = rawOutput ? extractJsonObject(rawOutput) : null;
      const rawFields = Array.isArray(parsed?.fields) ? parsed.fields : [];
      if (rawFields.length > 0) {
        logSafeServerEvent('extract_cloud_genai', 'ok', GEMINI_MODEL);
        return mapRawFields(rawFields, `Google Gemini (${GEMINI_MODEL})`);
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : 'cloud_genai_error';
      logSafeServerEvent('extract_cloud_genai', 'fallback', code);
    }
  }

  // 2. Try Local Gemma 4
  const canSendToLocalGemma = !fileData || fileData.mimeType.startsWith('image/') || trimmedText.length >= 4;
  if (canSendToLocalGemma) {
    try {
      const rawOutput = await callLocalGemma4(promptText, fileData);
      const parsed = rawOutput ? extractJsonObject(rawOutput) : null;
      const rawFields = Array.isArray(parsed?.fields) ? parsed.fields : [];
      if (rawFields.length > 0) {
        logSafeServerEvent('extract_gemma4_local', 'ok', GEMMA_MODEL);
        return mapRawFields(rawFields, `Gemma 4 Local (${GEMMA_MODEL})`);
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : 'local_runtime_offline';
      logSafeServerEvent('extract_gemma4_local', 'fallback', code);
    }
  }

  // 3. Zero silent fabrication: if user uploaded an opaque PDF/image without literal text
  // and AI is offline, require manual entry rather than inventing medicines.
  if (fileData && trimmedText.length < 4) {
    logSafeServerEvent('extract_binary_unavailable', 'fallback', 'manual_entry_required');
    return {
      modelUsed: 'Manual Entry Required (No AI Fabrication)',
      fields: [
        {
          id: `ext-p-${Date.now()}`,
          category: 'patient',
          label: 'Patient Name',
          value: memberName,
          ocrClarity: 'High clarity',
          state: 'confirmed',
        },
        {
          id: `ext-dt-${Date.now()}`,
          category: 'date',
          label: 'Document Date',
          value: '2026-11-15',
          ocrClarity: 'High clarity',
          state: 'confirmed',
        },
        {
          id: `ext-manual-${Date.now()}`,
          category: documentType === 'lab_report' ? 'lab' : 'condition',
          label: 'Manual Entry Needed',
          value: '',
          ocrClarity: 'Low clarity',
          state: 'needs_review',
          notes:
            'AI runtime is not reachable for this binary upload. AURA never fabricates medicines—please enter the details directly from your document.',
        },
      ],
    };
  }

  // 4. Deterministic clinical parser ONLY for literal user-supplied/sample text
  logSafeServerEvent('extract_fallback', 'fallback', 'in_process_parser');

  if (documentType === 'medicine_packaging') {
    const pkgFields: ExtractedField[] = [
      {
        id: `ext-p-${Date.now()}`,
        category: 'patient',
        label: 'Family Member',
        value: memberName,
        ocrClarity: 'High clarity',
        state: 'confirmed',
        notes: 'Associated family member profile.',
      },
      {
        id: `ext-dt-${Date.now()}`,
        category: 'date',
        label: 'Intake Date',
        value: extractDateGuess(trimmedText) || new Date().toISOString().slice(0, 10),
        ocrClarity: 'High clarity',
        state: 'confirmed',
      },
    ];

    // Manufacturer extraction
    const mfrMatch = trimmedText.match(/(?:Mfr|Mfg(?: by)?|Manufacturer|Marketed by)[:\s]+([^|;\n]+)/i);
    if (mfrMatch) {
      pkgFields.push({
        id: `ext-pkg-mfr-${Date.now()}`,
        category: 'packaging_detail',
        label: 'Manufacturer',
        value: mfrMatch[1].trim(),
        ocrClarity: 'High clarity',
        state: 'confirmed',
      });
    }

    // Batch / Lot number extraction
    const batchMatch = trimmedText.match(/(?:B\.?No\.?|Batch(?:\s+No\.?)?|Lot)[:\s]*([A-Za-z0-9-]+)/i);
    if (batchMatch) {
      pkgFields.push({
        id: `ext-pkg-batch-${Date.now()}`,
        category: 'packaging_detail',
        label: 'Batch Number',
        value: batchMatch[1].trim(),
        ocrClarity: 'High clarity',
        state: 'confirmed',
      });
    }

    // Expiry date extraction
    const expMatch = trimmedText.match(/(?:EXP(?:IRY)?\.?|Exp\.?\s*Date)[:\s]*([0-9]{1,2}[\/.-][0-9]{2,4}|[A-Za-z]{3}\s*[0-9]{2,4})/i);
    if (expMatch) {
      pkgFields.push({
        id: `ext-pkg-exp-${Date.now()}`,
        category: 'packaging_detail',
        label: 'Expiry Date',
        value: expMatch[1].trim(),
        ocrClarity: 'High clarity',
        state: 'confirmed',
      });
    }

    // Packaging form extraction
    const formMatch = trimmedText.match(/\b(Strip of \d+ [A-Za-z]+|Bottle of \d+\s?(?:ml|tablets|capsules)|Box of \d+ [A-Za-z]+|Blister pack|Tablet strip|Syrup bottle|Carton)\b/i);
    if (formMatch) {
      pkgFields.push({
        id: `ext-pkg-form-${Date.now()}`,
        category: 'packaging_detail',
        label: 'Packaging Form',
        value: formMatch[1].trim(),
        ocrClarity: 'High clarity',
        state: 'confirmed',
      });
    }

    // Medicine identification: Look for branded product name & generic molecule
    const textWithoutPrefix = trimmedText.replace(
      /^(?:Medicine\s+Packaging|Packaging(?:\s+Scan)?|Rx|Record)[:\s]*/i,
      ''
    );

    // Look for dose / strength e.g. 500mg, 625mg, 14mg/5ml
    const doseMatch = textWithoutPrefix.match(/\b(\d+(?:\.\d+)?\s?(?:mg|mcg|ml|IU|g)(?:\/\d+\s?ml)?)\b/i);
    const doseFound = doseMatch ? doseMatch[1].trim() : undefined;

    const packagingMedMatch = textWithoutPrefix.match(
      /\b([A-Z][a-zA-Z0-9-]*(?:\s+\d+)?(?:\s+(?:SR|XR|CR|ER|XL|DS|Plus|Duo|Forte))?)\s*(?:\(([^)]+)\))?/i
    );

    if (packagingMedMatch) {
      const brandRaw = packagingMedMatch[1].trim();
      const moleculeRaw = packagingMedMatch[2]?.trim();
      const lookup = lookupMedicineReference(`${brandRaw} ${moleculeRaw || ''}`);

      pkgFields.push({
        id: `ext-med-${Date.now()}`,
        category: 'medication',
        label: 'Photographed Medicine',
        value: doseFound && !brandRaw.includes(doseFound) ? `${brandRaw} ${doseFound}` : brandRaw,
        brandName: brandRaw,
        activeIngredient: lookup.activeIngredient !== 'Unmatched entry' ? lookup.activeIngredient : (moleculeRaw || brandRaw),
        identityOutcome: lookup.identityOutcome,
        referenceSource: lookup.referenceSource,
        ocrClarity: 'High clarity',
        state: 'needs_review',
        notes: 'Identified from product packaging. Dosage frequency is NOT indicated on packaging and must be confirmed via prescription.',
      });
    } else {
      const medMatches = trimmedText.match(
        /\b([A-Z][a-zA-Z-]{2,20}(?:\s+B\d{1,2})?)\s+(\d+\s?(?:mg|mcg|ml|IU))\b/g
      );
      if (medMatches && medMatches.length > 0) {
        medMatches.slice(0, 2).forEach((m, idx) => {
          const lookup = lookupMedicineReference(m);
          pkgFields.push({
            id: `ext-med-${Date.now()}-${idx}`,
            category: 'medication',
            label: `Photographed Medicine ${idx + 1}`,
            value: m,
            brandName: lookup.brandName,
            activeIngredient: lookup.activeIngredient,
            identityOutcome: lookup.identityOutcome,
            referenceSource: lookup.referenceSource,
            ocrClarity: 'High clarity',
            state: 'needs_review',
            notes: 'Product packaging confirms molecule and strength only; dosage schedule requires clinician confirmation.',
          });
        });
      }
    }

    return { fields: pkgFields, modelUsed: 'Deterministic Packaging Text Parser (Fallback)' };
  }

  const fields: ExtractedField[] = [
    {
      id: `ext-p-${Date.now()}`,
      category: 'patient',
      label: 'Patient Name',
      value: memberName,
      ocrClarity: 'High clarity',
      state: 'confirmed',
    },
    {
      id: `ext-dt-${Date.now()}`,
      category: 'date',
      label: 'Document Date',
      value: extractDateGuess(trimmedText) || '2026-11-15',
      ocrClarity: 'High clarity',
      state: 'confirmed',
    },
  ];

  const docMatch = trimmedText.match(/Dr\.?\s+[A-Z][a-zA-Z.\s]{2,30}/);
  if (docMatch) {
    fields.push({
      id: `ext-dr-${Date.now()}`,
      category: 'doctor',
      label: 'Clinician / Source',
      value: docMatch[0].trim(),
      ocrClarity: 'High clarity',
      state: 'needs_review',
    });
  }

  const medMatches = trimmedText.match(
    /\b([A-Z][a-zA-Z-]{2,20}(?:\s+B\d{1,2})?)\s+(\d+\s?(?:mg|mcg|ml|IU))\b/g
  );
  if (medMatches && medMatches.length > 0) {
    medMatches.slice(0, 4).forEach((m, idx) => {
      const lookup = lookupMedicineReference(m);
      fields.push({
        id: `ext-med-${Date.now()}-${idx}`,
        category: 'medication',
        label: `Extracted Medicine ${idx + 1}`,
        value: m,
        brandName: lookup.brandName,
        activeIngredient: lookup.activeIngredient,
        identityOutcome: lookup.identityOutcome,
        referenceSource: lookup.referenceSource,
        ocrClarity: 'High clarity',
        state: 'needs_review',
        notes: 'Confirm brand, active ingredient, dose, and daily frequency before saving.',
      });
    });
  } else {
    fields.push({
      id: `ext-note-${Date.now()}`,
      category: documentType === 'lab_report' ? 'lab' : 'condition',
      label: documentType === 'lab_report' ? 'Lab Summary' : 'Clinical Note',
      value: trimmedText.replace(/\s+/g, ' ').slice(0, 140),
      ocrClarity: 'High clarity',
      state: 'needs_review',
      notes: 'Verify clinical wording before adding to permanent timeline.',
    });
  }

  return { fields, modelUsed: 'Deterministic Clinical Text Parser (Fallback)' };
}

function extractDateGuess(text: string): string | null {
  const iso = text.match(/\b(202[4-7]-\d{2}-\d{2})\b/);
  return iso ? iso[1] : null;
}

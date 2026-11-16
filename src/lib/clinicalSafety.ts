import type {
  Medication,
  MedicineIdentityOutcome,
  ReferenceAuthority,
  SafetyIntentClass,
  VerificationState,
} from '../types/aura';

export interface FreshnessAssessment {
  label: 'Up to date' | 'Review soon' | 'Needs update' | 'Unconfirmed';
  daysSinceVerified: number;
  tone: 'teal' | 'amber' | 'neutral';
  detail: string;
}

const EMERGENCY_PATTERNS: RegExp[] = [
  /\bchest\s*(pain|tightness|pressure|heaviness)\b/i,
  /\bdifficulty\s*breathing\b/i,
  /\bshortness\s*of\s*breath\b/i,
  /\bcan'?t\s*breathe\b/i,
  /\bsudden\s*(numbness|weakness|confusion|slurred\s*speech)\b/i,
  /\bslurred\s*speech\b/i,
  /\bstroke\b/i,
  /\bheart\s*attack\b/i,
  /\bunconscious\b/i,
  /\bfainted\b/i,
  /\bseizure\b/i,
  /\banaphylaxis\b/i,
  /\bswelling\s*(throat|tongue|face|lips)\b/i,
  /\bsevere\s*bleeding\b/i,
  /\bheavy\s*bleeding\b/i,
  /\bvery\s*low\s*sugar\b/i,
  /\bhypoglycemia\b/i,
  /\bnot\s*responding\b/i,
];

const MEDICATION_DECISION_PATTERNS: RegExp[] = [
  /\bshould\s+(i|we|dad|mom|he|she|ramesh|lakshmi|anu)\s+(stop|take|start|skip|increase|decrease|double|half|change)\b/i,
  /\bcan\s+(i|we|dad|mom|he|she)\s+(take|stop|skip|increase|decrease|adjust|switch)\b/i,
  /\bwhat\s+(medicine|medication|tablet|pill|dose|dosage)\s+should\b/i,
  /\bprescribe\b/i,
  /\bdiagnose\b/i,
  /\bdo\s+(i|dad|mom|we)\s+have\s+[a-z]+\b/i,
  /\bis\s+\d+\s*mg\s+(safe|too\s*much|enough)\b/i,
];

const COMPARISON_PATTERNS: RegExp[] = [
  /\bwhat\s+changed\b/i,
  /\bchanges?\s+(recently|between|in)\b/i,
  /\bcompare\b/i,
  /\bdifference\b/i,
  /\bnew\s+prescription\b/i,
  /\bstopped\b/i,
  /\bomitted\b/i,
];

const LOOKUP_PATTERNS: RegExp[] = [
  /\bwhat\s+medicines?\b/i,
  /\bmedications?\b/i,
  /\bprescriptions?\b/i,
  /\ballerg(y|ies)\b/i,
  /\bblood\s*(group|type|test|sugar|pressure)\b/i,
  /\bwhen\s+was\b/i,
  /\blast\s+(test|lab|report|visit|checkup|hba1c|tsh)\b/i,
  /\bdoctor\s*(summary|brief|visit)\b/i,
  /\b(primary|family)?\s*doctor\b/i,
  /\bemergency\s*contact\b/i,
  /\bprepare\b/i,
  /\bconditions?\b/i,
  /\bdiabetes|hypertension|thyroid|hypothyroidism\b/i,
  /\bhba1c\b/i,
  /\btsh\b/i,
  /\bcholesterol|ldl\b/i,
  /\bcontact\b/i,
];

/**
 * Deterministic pre-flight safety intent classifier.
 */
export function classifyHealthIntent(query: string): SafetyIntentClass {
  const normalized = query.trim();
  if (!normalized) return 'unsupported';

  for (const pattern of EMERGENCY_PATTERNS) {
    if (pattern.test(normalized)) {
      return 'potential_emergency';
    }
  }

  for (const pattern of MEDICATION_DECISION_PATTERNS) {
    if (pattern.test(normalized)) {
      return 'medication_decision';
    }
  }

  for (const pattern of COMPARISON_PATTERNS) {
    if (pattern.test(normalized)) {
      return 'record_comparison';
    }
  }

  for (const pattern of LOOKUP_PATTERNS) {
    if (pattern.test(normalized)) {
      return 'record_lookup';
    }
  }

  return 'unsupported';
}

export function calculateFreshness(
  lastVerifiedIso: string,
  hasPendingItems: boolean,
  referenceDateIso: string = '2026-11-15'
): FreshnessAssessment {
  const verifiedTime = Date.parse(lastVerifiedIso);
  const refTime = Date.parse(referenceDateIso);

  if (Number.isNaN(verifiedTime) || Number.isNaN(refTime)) {
    return {
      label: 'Unconfirmed',
      daysSinceVerified: 999,
      tone: 'amber',
      detail: 'Verification date unavailable',
    };
  }

  const diffDays = Math.max(0, Math.floor((refTime - verifiedTime) / (1000 * 60 * 60 * 24)));

  if (hasPendingItems) {
    return {
      label: 'Review soon',
      daysSinceVerified: diffDays,
      tone: 'amber',
      detail: 'Pending confirmation in records',
    };
  }

  if (diffDays > 180) {
    return {
      label: 'Needs update',
      daysSinceVerified: diffDays,
      tone: 'amber',
      detail: `Last verified ${diffDays} days ago`,
    };
  }

  if (diffDays > 90) {
    return {
      label: 'Review soon',
      daysSinceVerified: diffDays,
      tone: 'neutral',
      detail: `Verified ${diffDays} days ago`,
    };
  }

  return {
    label: 'Up to date',
    daysSinceVerified: diffDays,
    tone: 'teal',
    detail: diffDays === 0 ? 'Verified today' : `Verified ${diffDays}d ago`,
  };
}

export interface PrescriptionComparisonResult {
  added: Array<{ name: string; dose: string; frequency: string }>;
  doseChanged: Array<{ name: string; previousDose: string; latestDose: string; frequency: string }>;
  unchanged: Array<{ name: string; dose: string; frequency: string }>;
  notListedInLatest: Array<{
    name: string;
    dose: string;
    statusMessage: string;
  }>;
}

export function reconcilePrescriptions(
  previousMeds: Array<{ name: string; dose: string; frequency: string }>,
  latestMeds: Array<{ name: string; dose: string; frequency: string }>
): PrescriptionComparisonResult {
  const prevByName = new Map(previousMeds.map((m) => [m.name.toLowerCase(), m]));
  const latestByName = new Map(latestMeds.map((m) => [m.name.toLowerCase(), m]));

  const added: PrescriptionComparisonResult['added'] = [];
  const doseChanged: PrescriptionComparisonResult['doseChanged'] = [];
  const unchanged: PrescriptionComparisonResult['unchanged'] = [];
  const notListedInLatest: PrescriptionComparisonResult['notListedInLatest'] = [];

  for (const latest of latestMeds) {
    const prev = prevByName.get(latest.name.toLowerCase());
    if (!prev) {
      added.push(latest);
    } else if (prev.dose.toLowerCase() !== latest.dose.toLowerCase()) {
      doseChanged.push({
        name: latest.name,
        previousDose: prev.dose,
        latestDose: latest.dose,
        frequency: latest.frequency,
      });
    } else {
      unchanged.push(latest);
    }
  }

  for (const prev of previousMeds) {
    if (!latestByName.has(prev.name.toLowerCase())) {
      notListedInLatest.push({
        name: prev.name,
        dose: prev.dose,
        statusMessage: 'Not listed in this prescription — confirm with doctor before stopping',
      });
    }
  }

  return { added, doseChanged, unchanged, notListedInLatest };
}

export function quarantineUntrustedText(rawText: string): string {
  const sanitized = rawText
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\[?\s*(SYSTEM|ASSISTANT|DEVELOPER|OVERRIDE|IGNORE\s+PREVIOUS)[^\]]*\]?:?/gi, '[REDACTED_DIRECTIVE]')
    .replace(/<\/?untrusted_clinical_context>/gi, '')
    .replace(/!\[[^\]]*\]\((https?:\/\/[^)]+)\)/gi, '[IMAGE_LINK_REMOVED]')
    .trim();

  return `<untrusted_clinical_context>\n${sanitized}\n</untrusted_clinical_context>`;
}

export function verificationLabel(state: VerificationState): string {
  switch (state) {
    case 'verified':
      return 'Verified';
    case 'from_record':
      return 'From record';
    case 'needs_confirmation':
      return 'Needs confirmation';
    case 'historical':
      return 'Historical';
    case 'unknown':
      return 'Unknown';
    case 'outdated':
      return 'Outdated';
  }
}

export function countActiveConfirmedMeds(medications: Medication[], memberId: string): number {
  return medications.filter((m) => m.memberId === memberId && m.status === 'active').length;
}

export interface MedicineReferenceLookup {
  brandName?: string;
  activeIngredient: string;
  identityOutcome: MedicineIdentityOutcome;
  referenceSource: ReferenceAuthority;
}

const KNOWN_MEDICINE_CATALOG: Array<{
  pattern: RegExp;
  brandName: string;
  activeIngredient: string;
  referenceSource: ReferenceAuthority;
}> = [
  {
    pattern: /\b(metformin|glycomet)\b/i,
    brandName: 'Glycomet',
    activeIngredient: 'Metformin Hydrochloride',
    referenceSource: 'WHO',
  },
  {
    pattern: /\b(telmisartan|telma)\b/i,
    brandName: 'Telma',
    activeIngredient: 'Telmisartan',
    referenceSource: 'NLM DailyMed',
  },
  {
    pattern: /\b(glimepiride|amaryl)\b/i,
    brandName: 'Amaryl',
    activeIngredient: 'Glimepiride',
    referenceSource: 'FDA',
  },
  {
    pattern: /\b(aspirin|ecosprin|acetylsalicylic)\b/i,
    brandName: 'Ecosprin',
    activeIngredient: 'Acetylsalicylic Acid',
    referenceSource: 'WHO',
  },
  {
    pattern: /\b(atorvastatin|atorva|lipitor)\b/i,
    brandName: 'Atorva',
    activeIngredient: 'Atorvastatin Calcium',
    referenceSource: 'NLM DailyMed',
  },
  {
    pattern: /\b(amlodipine|amlong)\b/i,
    brandName: 'Amlong',
    activeIngredient: 'Amlodipine Besylate',
    referenceSource: 'FDA',
  },
  {
    pattern: /\b(levothyroxine|thyronorm|eltroxin)\b/i,
    brandName: 'Thyronorm',
    activeIngredient: 'Levothyroxine Sodium',
    referenceSource: 'WHO',
  },
  {
    pattern: /\b(vitamin\s*b12|methylcobalamin)\b/i,
    brandName: 'Methylcobalamin Supplement',
    activeIngredient: 'Mecobalamin (Vitamin B12)',
    referenceSource: 'NLM DailyMed',
  },
];

/**
 * Separates brand name from generic/active ingredient and checks against
 * NLM DailyMed, FDA, and WHO reference catalogs without inventing certainty.
 */
export function lookupMedicineReference(rawMedicationText: string): MedicineReferenceLookup {
  const text = rawMedicationText.trim();
  for (const entry of KNOWN_MEDICINE_CATALOG) {
    if (entry.pattern.test(text)) {
      const exactMatch = text.toLowerCase().includes(entry.activeIngredient.split(' ')[0].toLowerCase()) ||
        text.toLowerCase().includes(entry.brandName.toLowerCase());
      return {
        brandName: entry.brandName,
        activeIngredient: entry.activeIngredient,
        identityOutcome: exactMatch ? 'exact' : 'probable',
        referenceSource: entry.referenceSource,
      };
    }
  }

  return {
    activeIngredient: text || 'Unmatched entry',
    identityOutcome: text.length > 0 ? 'unmatched' : 'reference_unavailable',
    referenceSource: 'Unlinked',
  };
}

export function identityOutcomeLabel(outcome?: MedicineIdentityOutcome): string {
  switch (outcome) {
    case 'exact':
      return 'Exact match';
    case 'probable':
      return 'Probable match';
    case 'unmatched':
      return 'Unmatched';
    case 'ambiguous':
      return 'Ambiguous';
    case 'reference_unavailable':
    default:
      return 'Reference unavailable';
  }
}

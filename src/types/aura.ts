export type VerificationState =
  | 'verified'
  | 'from_record'
  | 'needs_confirmation'
  | 'historical'
  | 'unknown'
  | 'outdated';

export type MedicationStatus =
  | 'active'
  | 'historical'
  | 'needs_confirmation';

export type MedicineIdentityOutcome =
  | 'exact'
  | 'probable'
  | 'unmatched'
  | 'ambiguous'
  | 'reference_unavailable';

export type ReferenceAuthority = 'NLM DailyMed' | 'FDA' | 'WHO' | 'Unlinked';

export type QualitativeClarity = 'High clarity' | 'Check handwriting' | 'Low clarity';

export type DocumentType =
  | 'prescription'
  | 'lab_report'
  | 'visit_note'
  | 'discharge_summary'
  | 'manual_note'
  | 'medicine_packaging';

export type TimelineCategory =
  | 'prescription'
  | 'lab_report'
  | 'visit'
  | 'medication_change'
  | 'vital';

export type SafetyIntentClass =
  | 'potential_emergency'
  | 'medication_decision'
  | 'record_lookup'
  | 'record_comparison'
  | 'unsupported';

export type AppTab =
  | 'home'
  | 'family'
  | 'records'
  | 'ask'
  | 'member'
  | 'timeline'
  | 'medicines'
  | 'doctor_brief'
  | 'settings';

export interface AllergyRecord {
  id: string;
  allergen: string;
  severity: 'Severe' | 'Moderate' | 'Mild' | 'Unknown';
  reaction?: string;
  verificationState: VerificationState;
  sourceDocId?: string;
  sourceLabel?: string;
  updatedAt: string;
}

export interface ConditionRecord {
  id: string;
  name: string;
  sinceYear?: string;
  notes?: string;
  verificationState: VerificationState;
  sourceDocId?: string;
  sourceLabel?: string;
}

export interface ContactPerson {
  name: string;
  relationship: string;
  phone: string;
}

export interface FamilyMember {
  id: string;
  fullName: string;
  familyRoleLabel: 'Dad' | 'Mom' | 'Sister' | 'Self' | string;
  age: number;
  bloodGroup: string;
  bloodGroupVerified: VerificationState;
  allergyStatus: 'known' | 'none_known' | 'unknown_needs_confirmation';
  allergies: AllergyRecord[];
  conditions: ConditionRecord[];
  emergencyContact: ContactPerson;
  primaryDoctor: {
    name: string;
    specialty: string;
    clinic: string;
    phone: string;
  };
  emergencyEnabled: boolean;
  lastVerifiedAt: string;
  lastSyncedAt: string;
  permissionRole: 'Caregiver (Full Edit)' | 'Member (View & Add)' | 'Viewer (Read Only)';
}

export interface Medication {
  id: string;
  memberId: string;
  name: string;
  brandName?: string;
  genericName?: string;
  formPackaging?: string;
  dose: string;
  frequency: string;
  timingNotes?: string;
  status: MedicationStatus;
  verificationState: VerificationState;
  identityOutcome?: MedicineIdentityOutcome;
  referenceSource?: ReferenceAuthority;
  prescribedBy?: string;
  startDate: string;
  endDate?: string;
  sourceDocId?: string;
  sourceTitle?: string;
  changeNote?: string;
  previousDose?: string;
  omissionFlag?: boolean;
}

export interface LabMetric {
  id: string;
  memberId: string;
  testName: string;
  value: string;
  numericValue: number;
  unit: string;
  referenceRange: string;
  flag: 'Normal' | 'Elevated' | 'Borderline' | 'Low';
  measuredAt: string;
  sourceDocId: string;
  sourceTitle: string;
  verificationState: VerificationState;
}

export interface HealthDocument {
  id: string;
  memberId: string;
  title: string;
  type: DocumentType;
  date: string;
  doctorOrLab: string;
  status: VerificationState;
  summary: string;
  rawExcerpt: string;
  extractedCount?: number;
  storageKey?: string;
}

export interface TimelineEvent {
  id: string;
  memberId: string;
  category: TimelineCategory;
  title: string;
  date: string;
  clinicianOrSource: string;
  summary: string;
  details: string[];
  verificationState: VerificationState;
  sourceDocId?: string;
  sourceTitle?: string;
}

export interface ExtractedField {
  id: string;
  category: 'patient' | 'doctor' | 'date' | 'medication' | 'allergy' | 'condition' | 'lab' | 'packaging_detail';
  label: string;
  value: string;
  secondaryValue?: string;
  brandName?: string;
  activeIngredient?: string;
  identityOutcome?: MedicineIdentityOutcome;
  referenceSource?: ReferenceAuthority;
  ocrClarity?: QualitativeClarity;
  state: 'confirmed' | 'needs_review';
  notes?: string;
}

export interface ExtractionDraft {
  id: string;
  memberId: string;
  documentId: string;
  documentTitle: string;
  documentType: DocumentType;
  createdAt: string;
  attentionSummary: string;
  status: 'pending_review' | 'completed';
  fields: ExtractedField[];
}

export interface EvidenceClaim {
  statement: string;
  sourceDocId: string;
  sourceTitle: string;
  sourceDate: string;
  verificationState: VerificationState;
}

export interface AskResponse {
  question: string;
  intentClass: SafetyIntentClass;
  answer: string;
  claims: EvidenceClaim[];
  limitations: string[];
  modelUsed: string;
  emergencyEscalation?: {
    headline: string;
    instructions: string[];
    helpline: string;
  };
  safetyRefusal?: {
    reason: string;
    guidance: string;
  };
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  scope: string;
  outcome: 'allowed' | 'blocked' | 'escalated';
}

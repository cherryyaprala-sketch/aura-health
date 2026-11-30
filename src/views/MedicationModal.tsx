import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Pill,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Medication, MedicationStatus, VerificationState } from '../types/aura';
import { lookupMedicineReference } from '../lib/clinicalSafety';
import { Button } from '../components/ui';

export interface MedicationFormData {
  id?: string;
  name: string;
  brandName?: string;
  genericName?: string;
  dose: string;
  formPackaging?: string;
  frequency: string;
  timingNotes?: string;
  startDate: string;
  endDate?: string;
  status: MedicationStatus;
  verificationState: VerificationState;
  prescribedBy?: string;
  sourceTitle?: string;
  changeNote?: string;
  omissionFlag?: boolean;
}

interface MedicationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: MedicationFormData) => Promise<void>;
  mode: 'create' | 'edit';
  initialData?: Medication | null;
  memberName: string;
  memberId: string;
  isSaving?: boolean;
  error?: string | null;
}

const COMMON_FORMS = [
  'Tablet',
  'Capsule',
  'Syrup / Liquid',
  'Injection',
  'Inhaler',
  'Topical Cream / Ointment',
  'Eye / Ear Drops',
  'Patch',
  'Other',
];

const COMMON_FREQUENCIES = [
  'Once daily morning after food',
  'Once daily night at bedtime',
  'Once daily morning before food',
  'Twice daily after meals (morning and night)',
  'Thrice daily after meals',
  'As needed for symptoms (SOS)',
  'Once weekly',
];

export function MedicationModal({
  isOpen,
  onClose,
  onSave,
  mode,
  initialData,
  memberName,
  memberId,
  isSaving = false,
  error = null,
}: MedicationModalProps) {
  const [name, setName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [genericName, setGenericName] = useState('');
  const [dose, setDose] = useState('');
  const [formPackaging, setFormPackaging] = useState('Tablet');
  const [frequency, setFrequency] = useState(COMMON_FREQUENCIES[0]);
  const [customFrequency, setCustomFrequency] = useState('');
  const [timingNotes, setTimingNotes] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState<MedicationStatus>('active');
  const [verificationState, setVerificationState] = useState<VerificationState>('verified');
  const [prescribedBy, setPrescribedBy] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  // Prefill or reset on open
  useEffect(() => {
    if (!isOpen) {
      setLocalError(null);
      return;
    }
    setLocalError(null);

    if (mode === 'edit' && initialData) {
      setName(initialData.name || '');
      setBrandName(initialData.brandName || '');
      setGenericName(initialData.genericName || initialData.name || '');
      setDose(initialData.dose || '');
      setFormPackaging(initialData.formPackaging || 'Tablet');
      if (COMMON_FREQUENCIES.includes(initialData.frequency)) {
        setFrequency(initialData.frequency);
        setCustomFrequency('');
      } else {
        setFrequency('custom');
        setCustomFrequency(initialData.frequency || '');
      }
      setTimingNotes(initialData.timingNotes || '');
      setStartDate(initialData.startDate || new Date().toISOString().slice(0, 10));
      setEndDate(initialData.endDate || '');
      setStatus(initialData.status);
      setVerificationState(initialData.verificationState);
      setPrescribedBy(initialData.prescribedBy || '');
      setSourceTitle(initialData.sourceTitle || '');
    } else {
      // Create defaults
      setName('');
      setBrandName('');
      setGenericName('');
      setDose('');
      setFormPackaging('Tablet');
      setFrequency(COMMON_FREQUENCIES[0]);
      setCustomFrequency('');
      setTimingNotes('');
      setStartDate(new Date().toISOString().slice(0, 10));
      setEndDate('');
      setStatus('active');
      setVerificationState('verified');
      setPrescribedBy('');
      setSourceTitle('Caregiver Verified Entry');
    }
  }, [isOpen, mode, initialData]);

  // Auto-suggest clinical generic molecule when name changes in create mode
  const handleNameBlur = () => {
    if (name.trim() && !genericName.trim()) {
      const lookup = lookupMedicineReference(name);
      if (lookup.activeIngredient) {
        setGenericName(lookup.activeIngredient);
      }
      if (lookup.brandName && !brandName) {
        setBrandName(lookup.brandName);
      }
    }
  };

  // Keyboard dismiss
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const cleanName = name.trim();
    const cleanDose = dose.trim();
    const resolvedFreq = frequency === 'custom' ? customFrequency.trim() : frequency;

    if (!cleanName) {
      setLocalError('Medication name is required.');
      return;
    }
    if (!cleanDose) {
      setLocalError('Dose / Strength is required (e.g. 500mg, 20mg).');
      return;
    }
    if (!resolvedFreq) {
      setLocalError('Frequency & administration instruction is required.');
      return;
    }

    const payload: MedicationFormData = {
      id: mode === 'edit' && initialData ? initialData.id : undefined,
      name: cleanName,
      brandName: brandName.trim() || undefined,
      genericName: genericName.trim() || cleanName,
      dose: cleanDose,
      formPackaging,
      frequency: resolvedFreq,
      timingNotes: timingNotes.trim() || undefined,
      startDate: startDate || new Date().toISOString().slice(0, 10),
      endDate: status === 'historical' ? (endDate || new Date().toISOString().slice(0, 10)) : undefined,
      status,
      verificationState,
      prescribedBy: prescribedBy.trim() || undefined,
      sourceTitle: sourceTitle.trim() || undefined,
    };

    try {
      await onSave(payload);
    } catch (err: any) {
      setLocalError(err?.message || 'Failed to persist medication record.');
    }
  };

  const activeError = localError || error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/45 backdrop-blur-xs transition-opacity animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="medication-modal-title"
    >
      <div className="relative w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-[#E3DFD5] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#E3DFD5] px-5 py-4 bg-[#F8F7F4] shrink-0">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E9F2F0] text-[#176B61] border border-[#C2DFD9]">
              <Pill className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="medication-modal-title" className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1B2422]">
                {mode === 'create' ? `Add Medication for ${memberName}` : `Edit ${initialData?.name || 'Medication'}`}
              </h2>
              <p className="text-xs text-[#485652]">
                Prescription Memory · Brand &amp; Generic Molecule Registry
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg p-1.5 text-[#667772] hover:bg-[#E3DFD5]/60 hover:text-[#1B2422] transition-colors disabled:opacity-50"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Clinical Invariant Notice Banner */}
        <div className="bg-[#FFFBEB] px-5 py-2.5 border-b border-[#FDE68A] flex items-start gap-2.5 shrink-0 text-xs text-[#92400E]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-[#B45309]" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong>Prescription Memory Invariant:</strong> Never guess dosage or assume discontinuation. Changes must reflect attending physician records or verified caregiver administration.
          </p>
        </div>

        {/* Error Alert Banner */}
        {activeError && (
          <div className="bg-[#FEF2F2] border-b border-[#FCA5A5] px-5 py-3 text-xs text-[#991B1B] flex items-center gap-2 shrink-0">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#B91C1C]" />
            <span className="font-semibold">{activeError}</span>
          </div>
        )}

        {/* Form Body (Scrollable) */}
        <form id="medication-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
          {/* Section 1: Molecule & Trade Identity */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#667772]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#176B61]" />
              <span>Medicine Identity</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="med-name" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Medicine / Brand Name <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="med-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={handleNameBlur}
                  placeholder="e.g. Metformin, Ecosprin 75, Telma 40"
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2.5 text-sm text-[#1B2422] placeholder-[#A0ACA8] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all font-medium"
                />
              </div>

              <div>
                <label htmlFor="med-generic" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Generic Molecule (Active Ingredient)
                </label>
                <input
                  id="med-generic"
                  type="text"
                  value={genericName}
                  onChange={(e) => setGenericName(e.target.value)}
                  placeholder="e.g. Aspirin, Metformin Hydrochloride"
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2.5 text-sm text-[#1B2422] placeholder-[#A0ACA8] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all font-medium"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="med-dose" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Dose / Strength <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="med-dose"
                  type="text"
                  required
                  value={dose}
                  onChange={(e) => setDose(e.target.value)}
                  placeholder="e.g. 500mg, 40mg, 75mg"
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2.5 text-sm text-[#1B2422] placeholder-[#A0ACA8] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all font-mono"
                />
              </div>

              <div>
                <label htmlFor="med-form" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Form / Packaging
                </label>
                <select
                  id="med-form"
                  value={formPackaging}
                  onChange={(e) => setFormPackaging(e.target.value)}
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3 py-2.5 text-sm text-[#1B2422] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all"
                >
                  {COMMON_FORMS.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="med-brand" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Trade / Manufacturer Name
                </label>
                <input
                  id="med-brand"
                  type="text"
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  placeholder="e.g. USV, Glenmark, Abbott"
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2.5 text-sm text-[#1B2422] placeholder-[#A0ACA8] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all text-xs"
                />
              </div>
            </div>
          </div>

          {/* Section 2: Frequency & Administration */}
          <div className="space-y-4 pt-4 border-t border-[#E3DFD5]">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#667772]">
              <Clock className="h-3.5 w-3.5 text-[#176B61]" />
              <span>Regimen &amp; Administration</span>
            </div>

            <div>
              <label htmlFor="med-frequency" className="block text-xs font-semibold text-[#1B2422] mb-1">
                Frequency Instruction <span className="text-[#B91C1C]">*</span>
              </label>
              <select
                id="med-frequency"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3 py-2.5 text-sm text-[#1B2422] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all mb-2"
              >
                {COMMON_FREQUENCIES.map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
                <option value="custom">Custom instruction...</option>
              </select>

              {frequency === 'custom' && (
                <input
                  type="text"
                  value={customFrequency}
                  onChange={(e) => setCustomFrequency(e.target.value)}
                  placeholder="Type specific frequency instructions..."
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2 text-sm text-[#1B2422] placeholder-[#A0ACA8] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="med-timing-notes" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Specific Timing Notes
                </label>
                <input
                  id="med-timing-notes"
                  type="text"
                  value={timingNotes}
                  onChange={(e) => setTimingNotes(e.target.value)}
                  placeholder="e.g. 15 mins before breakfast, with warm water"
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2.5 text-sm text-[#1B2422] placeholder-[#A0ACA8] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all"
                />
              </div>

              <div>
                <label htmlFor="med-prescriber" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Prescribing Doctor
                </label>
                <input
                  id="med-prescriber"
                  type="text"
                  value={prescribedBy}
                  onChange={(e) => setPrescribedBy(e.target.value)}
                  placeholder="e.g. Dr. Arvind Menon (Cardiology)"
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2.5 text-sm text-[#1B2422] placeholder-[#A0ACA8] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Status & Dates */}
          <div className="space-y-4 pt-4 border-t border-[#E3DFD5]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="med-status" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Clinical Regimen Status
                </label>
                <select
                  id="med-status"
                  value={status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as MedicationStatus;
                    setStatus(nextStatus);
                    if (nextStatus === 'historical' && !endDate) {
                      setEndDate(new Date().toISOString().slice(0, 10));
                    }
                  }}
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3 py-2.5 text-sm text-[#1B2422] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all"
                >
                  <option value="active">Active — Verified Daily Routine</option>
                  <option value="needs_confirmation">Needs Confirmation (Staged)</option>
                  <option value="historical">Past &amp; Historical (Archived)</option>
                </select>
              </div>

              <div>
                <label htmlFor="med-verification" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Verification State
                </label>
                <select
                  id="med-verification"
                  value={verificationState}
                  onChange={(e) => setVerificationState(e.target.value as VerificationState)}
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3 py-2.5 text-sm text-[#1B2422] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all"
                >
                  <option value="verified">Verified (Prescription Provenance)</option>
                  <option value="needs_confirmation">Needs Confirmation</option>
                  <option value="historical">Historical Record</option>
                  <option value="outdated">Outdated (&gt;6 months unreviewed)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="med-start-date" className="block text-xs font-semibold text-[#1B2422] mb-1">
                  Start Date
                </label>
                <input
                  id="med-start-date"
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2.5 text-sm text-[#1B2422] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all font-mono"
                />
              </div>

              {status === 'historical' && (
                <div>
                  <label htmlFor="med-end-date" className="block text-xs font-semibold text-[#1B2422] mb-1">
                    End / Discontinuation Date
                  </label>
                  <input
                    id="med-end-date"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full rounded-xl border border-[#E3DFD5] bg-white px-3.5 py-2.5 text-sm text-[#1B2422] focus:border-[#176B61] focus:ring-2 focus:ring-[#176B61]/15 outline-none transition-all font-mono"
                  />
                </div>
              )}
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="flex items-center justify-end gap-3 border-t border-[#E3DFD5] px-5 py-4 bg-[#F8F7F4] shrink-0">
          <Button
            variant="ghost"
            type="button"
            onClick={onClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            type="submit"
            form="medication-form"
            disabled={isSaving}
            icon={isSaving ? <Clock className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          >
            {isSaving ? 'Saving to Vault...' : mode === 'create' ? 'Save Medication' : 'Save Changes'}
          </Button>
        </div>
      </div>
    </div>
  );
}

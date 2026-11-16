import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck, X } from 'lucide-react';
import type { ExtractedField, ExtractionDraft, FamilyMember } from '../types/aura';
import { identityOutcomeLabel } from '../lib/clinicalSafety';

interface ExtractionReviewModalProps {
  draft: ExtractionDraft | null;
  member?: FamilyMember;
  onClose: () => void;
  onConfirmAndPromote: (draftId: string, updatedFields: ExtractedField[]) => void;
}

export function ExtractionReviewModal({
  draft,
  member,
  onClose,
  onConfirmAndPromote,
}: ExtractionReviewModalProps) {
  const [fields, setFields] = useState<ExtractedField[]>([]);

  useEffect(() => {
    if (draft) {
      setFields(draft.fields.map((f) => ({ ...f })));
    }
  }, [draft]);

  useEffect(() => {
    if (!draft) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [draft, onClose]);

  if (!draft) return null;

  const needsReviewCount = fields.filter((f) => f.state === 'needs_review').length;

  const toggleFieldState = (fieldId: string) => {
    setFields((prev) =>
      prev.map((f) =>
        f.id === fieldId
          ? { ...f, state: f.state === 'confirmed' ? 'needs_review' : 'confirmed' }
          : f
      )
    );
  };

  const updateFieldValue = (fieldId: string, newValue: string) => {
    setFields((prev) =>
      prev.map((f) => (f.id === fieldId ? { ...f, value: newValue } : f))
    );
  };

  const confirmAllAndSave = () => {
    const promoted = fields.map((f) => ({ ...f, state: 'confirmed' as const }));
    onConfirmAndPromote(draft.id, promoted);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="extraction-review-title"
    >
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl border border-[#E2E0D8] bg-white shadow-xl max-h-[92vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E0D8] px-5 py-4">
          <div>
            <p className="text-xs font-semibold text-[#92400E] mb-0.5">
              Human Verification Required
            </p>
            <h2 id="extraction-review-title" className="text-xl font-bold text-[#1E2725]">
              Review Extracted Details
            </h2>
            <p className="text-sm text-[#52605C]">
              {member ? `${member.fullName} (${member.familyRoleLabel}) · ` : ''}
              {draft.documentTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E0D8] text-[#52605C] hover:text-[#1E2725]"
            aria-label="Close review modal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-5 space-y-4">
          <div className="rounded-xl border border-[#E2E0D8] bg-[#F7F7F4] p-3.5 text-sm text-[#1E2725]">
            <strong className="font-semibold">Why review matters:</strong> Extracted prescriptions and lab values stay out of the Emergency Profile until you check and confirm them. You can edit any field below before saving.
          </div>

          <div className="space-y-3">
            {fields.map((field) => {
              const isConfirmed = field.state === 'confirmed';
              return (
                <div
                  key={field.id}
                  className={`rounded-xl border p-4 space-y-2 transition-colors ${
                    isConfirmed
                      ? 'border-[#E2E0D8] bg-white'
                      : 'border-[#F59E0B] bg-[#FFFBEB]/60'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor={`field-${field.id}`}
                      className="text-sm font-semibold text-[#1E2725]"
                    >
                      {field.label}
                    </label>

                    <button
                      type="button"
                      onClick={() => toggleFieldState(field.id)}
                      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
                        isConfirmed
                          ? 'bg-[#E8F2F0] text-[#0F4B44]'
                          : 'bg-[#FEF3C7] text-[#92400E]'
                      }`}
                    >
                      {isConfirmed ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Confirmed</span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Needs review (tap to confirm)</span>
                        </>
                      )}
                    </button>
                  </div>

                  <input
                    id={`field-${field.id}`}
                    type="text"
                    value={field.value}
                    onChange={(e) => updateFieldValue(field.id, e.target.value)}
                    placeholder="Enter confirmed clinical value..."
                    className="w-full min-h-[42px] rounded-lg border border-[#C9C6BC] bg-white px-3 text-[15px] font-medium text-[#1E2725]"
                  />

                  {(field.category === 'medication' ||
                    field.brandName ||
                    field.activeIngredient ||
                    field.ocrClarity) && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#52605C] pt-0.5">
                      {field.brandName && (
                        <span>
                          Brand: <strong className="font-semibold text-[#1E2725]">{field.brandName}</strong>
                        </span>
                      )}
                      {field.activeIngredient && (
                        <span>
                          Active ingredient:{' '}
                          <strong className="font-semibold text-[#1E2725]">{field.activeIngredient}</strong>
                        </span>
                      )}
                      {field.identityOutcome && (
                        <span>
                          Reference: <strong className="font-semibold text-[#1E2725]">{identityOutcomeLabel(field.identityOutcome)}</strong>
                          {field.referenceSource && field.referenceSource !== 'Unlinked'
                            ? ` · ${field.referenceSource}`
                            : ''}
                        </span>
                      )}
                      {field.ocrClarity && (
                        <span>
                          Readability: <strong className="font-medium text-[#1E2725]">{field.ocrClarity}</strong>
                        </span>
                      )}
                    </div>
                  )}

                  {field.secondaryValue && (
                    <p className="text-xs text-[#52605C]">{field.secondaryValue}</p>
                  )}
                  {field.notes && (
                    <p className="text-xs text-[#6D7A76]">{field.notes}</p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E0D8] px-5 py-4 bg-[#F7F7F4] rounded-b-2xl">
          <span className="text-xs font-medium text-[#52605C] tabular-nums">
            {needsReviewCount === 0
              ? 'All fields marked confirmed'
              : `${needsReviewCount} ${needsReviewCount === 1 ? 'field' : 'fields'} still marked needs review`}
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[#E2E0D8] bg-white px-4 py-2 text-sm font-medium text-[#1E2725] hover:bg-[#F0EFEA]"
            >
              Review Later
            </button>
            <button
              type="button"
              onClick={confirmAllAndSave}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#176B61] px-5 py-2 text-sm font-semibold text-white hover:bg-[#12564E] whitespace-nowrap"
            >
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Confirm &amp; Save to Verified Record</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  FileText,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { ExtractedField, ExtractionDraft, FamilyMember, HealthDocument } from '../types/aura';
import { identityOutcomeLabel } from '../lib/clinicalSafety';
import { Badge, Button } from '../components/ui';

interface ExtractionReviewModalProps {
  draft: ExtractionDraft | null;
  document?: HealthDocument;
  member?: FamilyMember;
  onClose: () => void;
  onConfirmAndPromote: (draftId: string, updatedFields: ExtractedField[]) => void;
}

export function ExtractionReviewModal({
  draft,
  document,
  member,
  onClose,
  onConfirmAndPromote,
}: ExtractionReviewModalProps) {
  const [fields, setFields] = useState<ExtractedField[]>([]);
  const [activeTab, setActiveTab] = useState<'fields' | 'source'>('fields');
  const [showOnlyUnreviewed, setShowOnlyUnreviewed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (draft) {
      setFields(draft.fields.map((f) => ({ ...f })));
      setActiveTab('fields');
      setIsSubmitting(false);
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

  const totalCount = fields.length;
  const needsReviewCount = fields.filter((f) => f.state === 'needs_review').length;
  const confirmedCount = fields.filter((f) => f.state === 'confirmed').length;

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

  const updateFieldLabel = (fieldId: string, newLabel: string) => {
    setFields((prev) =>
      prev.map((f) => (f.id === fieldId ? { ...f, label: newLabel } : f))
    );
  };

  const handleRejectField = (fieldId: string) => {
    // Explicitly reject/remove spurious or hallucinated field
    setFields((prev) => prev.filter((f) => f.id !== fieldId));
  };

  const confirmAllAndSave = () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    // Only promote reviewed and confirmed fields
    const promoted = fields.map((f) => ({ ...f, state: 'confirmed' as const }));
    onConfirmAndPromote(draft.id, promoted);
  };

  const saveConfirmedOnly = () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    // Only promote fields explicitly marked as confirmed
    const confirmedFields = fields.filter((f) => f.state === 'confirmed');
    onConfirmAndPromote(draft.id, confirmedFields);
  };

  const visibleFields = showOnlyUnreviewed
    ? fields.filter((f) => f.state === 'needs_review')
    : fields;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="extraction-review-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal Container */}
      <div className="relative z-10 w-full max-w-4xl rounded-t-3xl sm:rounded-3xl border border-[#E3DFD5] bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E3DFD5] px-5 sm:px-6 py-4.5 bg-[#F8F7F4]/70">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 rounded bg-[#FEF3C7] px-2 py-0.5 text-xs font-bold text-[#92400E] border border-[#FDE68A]">
                <AlertTriangle className="h-3 w-3 text-[#B45309]" aria-hidden="true" />
                Human Caregiver Verification Required
              </span>
              <span className="text-xs text-[#667772]">· Staged Candidate Fields</span>
            </div>
            <h2 id="extraction-review-title" className="font-['Plus_Jakarta_Sans'] text-xl font-bold tracking-tight text-[#1B2422]">
              Review Extracted Clinical Fields
            </h2>
            <p className="text-xs sm:text-sm text-[#485652] mt-0.5">
              {member ? <strong className="text-[#1B2422]">{member.fullName} ({member.familyRoleLabel})</strong> : 'Family Member'} · {draft.documentTitle}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E3DFD5] text-[#485652] hover:bg-[#F2EFEA] hover:text-[#1B2422] transition-colors"
            aria-label="Close review dialog"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Safety Warning Banner */}
        {draft.documentType === 'medicine_packaging' ? (
          <div className="bg-[#E9F2F0] border-b border-[#C2DFD9] px-5 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#0E4841]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#176B61]" aria-hidden="true" />
              <span>
                <strong>Packaging Safety Boundary:</strong> Photographed packaging establishes drug identity, strength, and batch details, but cannot prove active prescription or dosage schedule. Promoted medicines stage to <em>Needs Confirmation</em>.
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-semibold text-[#0E4841]">
                {confirmedCount}/{totalCount} Confirmed
              </span>
              {needsReviewCount > 0 && (
                <span className="rounded bg-[#176B61] px-2 py-0.5 text-[11px] font-bold text-white">
                  {needsReviewCount} Pending
                </span>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-[#FFFBEB] border-b border-[#FDE68A] px-5 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[#92400E]">
              <ShieldAlert className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
              <span>
                <strong>Clinical Invariant:</strong> Unconfirmed AI extractions do not enter Emergency Profiles or Doctor Briefs until you review and confirm them.
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="font-semibold text-[#92400E]">
                {confirmedCount}/{totalCount} Confirmed
              </span>
              {needsReviewCount > 0 && (
                <span className="rounded bg-[#B45309] px-2 py-0.5 text-[11px] font-bold text-white">
                  {needsReviewCount} Pending
                </span>
              )}
            </div>
          </div>
        )}

        {/* Tab Switcher for Mobile / Dual View for Desktop */}
        <div className="flex border-b border-[#E3DFD5] bg-[#F8F7F4] px-5 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('fields')}
            className={`min-h-[42px] px-4 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'fields'
                ? 'border-[#176B61] text-[#176B61]'
                : 'border-transparent text-[#667772] hover:text-[#1B2422]'
            }`}
          >
            Candidate Fields ({fields.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('source')}
            className={`min-h-[42px] px-4 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'source'
                ? 'border-[#176B61] text-[#176B61]'
                : 'border-transparent text-[#667772] hover:text-[#1B2422]'
            }`}
          >
            Original Document &amp; Excerpt
          </button>
        </div>

        {/* Body Area */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-6 space-y-5">
          {activeTab === 'source' ? (
            /* Source Document Excerpt Pane */
            <div className="rounded-2xl border border-[#E3DFD5] bg-[#F8F7F4] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2 border-b border-[#E3DFD5] pb-3">
                <div className="flex items-center gap-2 text-sm font-bold text-[#1B2422]">
                  <FileText className="h-4.5 w-4.5 text-[#176B61]" />
                  <span>Original Document Reference</span>
                </div>
                {document?.date && <span className="text-xs font-mono text-[#667772]">{document.date}</span>}
              </div>

              {document?.doctorOrLab && (
                <p className="text-xs text-[#485652]">
                  Attending Clinician / Facility: <strong className="text-[#1B2422]">{document.doctorOrLab}</strong>
                </p>
              )}

              <div className="space-y-1.5">
                <span className="text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
                  Raw Document Excerpt / OCR Text:
                </span>
                <pre className="rounded-xl border border-[#C9C4B7] bg-white p-4 text-xs text-[#1B2422] font-mono leading-relaxed whitespace-pre-wrap max-h-80 overflow-y-auto">
                  {document?.rawExcerpt || 'Original document text unavailable in demo mode.'}
                </pre>
              </div>

              <div className="flex justify-end pt-2">
                <Button variant="primary" size="sm" onClick={() => setActiveTab('fields')}>
                  Return to Fields Review
                </Button>
              </div>
            </div>
          ) : (
            /* Candidate Fields List Pane */
            <div className="space-y-4">
              {/* Filter controls */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#485652]">
                  Tap each item to confirm accuracy or edit clinical details directly.
                </span>
                <button
                  type="button"
                  onClick={() => setShowOnlyUnreviewed(!showOnlyUnreviewed)}
                  className="font-semibold text-[#176B61] hover:underline"
                >
                  {showOnlyUnreviewed ? 'Show all fields' : 'Show only unconfirmed'}
                </button>
              </div>

              {visibleFields.length === 0 ? (
                <div className="rounded-xl border border-[#E3DFD5] bg-[#F8F7F4] p-8 text-center text-sm text-[#667772]">
                  No unreviewed fields remaining. You can save your confirmed changes now.
                </div>
              ) : (
                <div className="space-y-3.5">
                  {visibleFields.map((field) => {
                    const isConfirmed = field.state === 'confirmed';
                    return (
                      <div
                        key={field.id}
                        className={`rounded-2xl border p-4 sm:p-5 transition-all shadow-2xs space-y-3 ${
                          isConfirmed
                            ? 'border-[#C2DFD9] bg-[#E9F2F0]/30'
                            : 'border-[#FDE68A] bg-[#FFFBEB]/60'
                        }`}
                      >
                        {/* Header: Label, Status Toggle, Reject button */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-bold border ${
                              field.category === 'packaging_detail'
                                ? 'bg-[#E9F2F0] text-[#0E4841] border-[#C2DFD9]'
                                : field.category === 'medication'
                                ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                                : 'bg-white text-[#1B2422] border-[#E3DFD5]'
                            }`}>
                              {field.category === 'packaging_detail' ? 'PACKAGING' : field.category.toUpperCase()}
                            </span>
                            <span className="text-xs sm:text-sm font-bold text-[#1B2422]">
                              {field.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Confirmation Toggle */}
                            <button
                              type="button"
                              onClick={() => toggleFieldState(field.id)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all shadow-2xs ${
                                isConfirmed
                                  ? 'bg-[#176B61] text-white hover:bg-[#11534B]'
                                  : 'bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] hover:bg-[#FDE68A]'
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
                                  <span>Needs Review (Tap to Confirm)</span>
                                </>
                              )}
                            </button>

                            {/* Reject / Dismiss button */}
                            <button
                              type="button"
                              onClick={() => handleRejectField(field.id)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-[#667772] hover:text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors"
                              title="Reject & Discard this extracted item"
                              aria-label={`Reject ${field.label}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Editable Field Input */}
                        <div>
                          <label htmlFor={`field-${field.id}`} className="sr-only">
                            {field.label} Value
                          </label>
                          <input
                            id={`field-${field.id}`}
                            type="text"
                            value={field.value}
                            onChange={(e) => updateFieldValue(field.id, e.target.value)}
                            placeholder="Enter confirmed value..."
                            className="w-full min-h-[42px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 text-sm font-semibold text-[#1B2422] focus:outline-none focus:ring-2 focus:ring-[#176B61]"
                          />
                        </div>

                        {/* Metadata Pills: Brand, Active Molecule, Reference Check, Clarity */}
                        {(field.brandName || field.activeIngredient || field.referenceSource || field.ocrClarity) && (
                          <div className="flex flex-wrap items-center gap-2 text-xs pt-1 border-t border-[#E3DFD5]/70">
                            {field.brandName && (
                              <span className="rounded bg-white px-2 py-0.5 border border-[#E3DFD5] text-[#485652]">
                                Brand: <strong className="text-[#1B2422]">{field.brandName}</strong>
                              </span>
                            )}
                            {field.activeIngredient && (
                              <span className="rounded bg-white px-2 py-0.5 border border-[#E3DFD5] text-[#485652]">
                                Molecule: <strong className="text-[#1B2422]">{field.activeIngredient}</strong>
                              </span>
                            )}
                            {field.identityOutcome && (
                              <span className="rounded bg-white px-2 py-0.5 border border-[#E3DFD5] text-[#0E4841]">
                                Reference: {identityOutcomeLabel(field.identityOutcome)}
                                {field.referenceSource && field.referenceSource !== 'Unlinked' ? ` (${field.referenceSource})` : ''}
                              </span>
                            )}
                            {field.ocrClarity && (
                              <span className="text-[#667772]">
                                OCR Clarity: <span className="font-semibold">{field.ocrClarity}</span>
                              </span>
                            )}
                          </div>
                        )}

                        {field.secondaryValue && (
                          <p className="text-xs text-[#485652] italic">{field.secondaryValue}</p>
                        )}
                        {field.notes && (
                          <p className="text-xs text-[#667772]">{field.notes}</p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-[#E3DFD5] px-5 sm:px-6 py-4 bg-[#F8F7F4]/80">
          <div className="text-xs text-[#485652]">
            {needsReviewCount === 0 ? (
              <span className="font-bold text-[#0E4841] flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-[#176B61]" />
                All candidate fields confirmed and ready for promotion
              </span>
            ) : (
              <span className="text-[#92400E] font-medium">
                {needsReviewCount} {needsReviewCount === 1 ? 'field' : 'fields'} unconfirmed. Unconfirmed fields will not be saved as verified.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button variant="secondary" size="md" onClick={onClose} disabled={isSubmitting}>
              Review Later
            </Button>

            {confirmedCount > 0 && needsReviewCount > 0 && (
              <Button
                variant="outline"
                size="md"
                onClick={saveConfirmedOnly}
                disabled={isSubmitting}
                icon={<ShieldCheck className="h-4 w-4" />}
              >
                {isSubmitting ? 'Saving...' : `Save ${confirmedCount} Confirmed Only`}
              </Button>
            )}

            <Button
              variant="primary"
              size="md"
              onClick={confirmAllAndSave}
              disabled={isSubmitting}
              icon={<ShieldCheck className="h-4 w-4" />}
              className="shadow-sm"
            >
              {isSubmitting
                ? 'Promoting...'
                : draft.documentType === 'medicine_packaging'
                ? 'Confirm All & Stage Medication'
                : 'Confirm All & Save Verified'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

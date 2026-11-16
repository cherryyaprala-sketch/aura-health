import React, { useState } from 'react';
import { FilePlus2, FileText } from 'lucide-react';
import type { ExtractionDraft, FamilyMember, HealthDocument } from '../types/aura';
import { EditorialIllustration, StatusLabel } from '../components/StatusLabel';

interface RecordsViewProps {
  members: FamilyMember[];
  documents: HealthDocument[];
  drafts: ExtractionDraft[];
  onOpenAddRecord: () => void;
  onViewDocument: (docId: string) => void;
  onReviewDraftByDocId: (docId: string) => void;
}

export function RecordsView({
  members,
  documents,
  drafts,
  onOpenAddRecord,
  onViewDocument,
  onReviewDraftByDocId,
}: RecordsViewProps) {
  const [filterMember, setFilterMember] = useState<string>('all');

  const filteredDocs = documents
    .filter((d) => (filterMember === 'all' ? true : d.memberId === filterMember))
    .sort((a, b) => b.date.localeCompare(a.date));

  const formatDocType = (t: HealthDocument['type']) => {
    switch (t) {
      case 'prescription':
        return 'Prescription';
      case 'lab_report':
        return 'Lab Report';
      case 'visit_note':
        return 'Visit Note';
      case 'discharge_summary':
        return 'Discharge Summary';
      case 'manual_note':
        return 'Caregiver Note';
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#E2E0D8] bg-white overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1E2725]">Health Records Vault</h1>
              <p className="mt-1 text-[16px] text-[#52605C]">
                Private family documents. Extracted fields stay in review staging until explicitly confirmed.
              </p>
            </div>
            <div>
              <button
                type="button"
                onClick={onOpenAddRecord}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#176B61] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12564E] whitespace-nowrap"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>Add health record</span>
              </button>
            </div>
          </div>

          <div className="md:col-span-4 border-t md:border-t-0 md:border-l border-[#E2E0D8] bg-[#F7F7F4] max-h-[190px]">
            <EditorialIllustration
              src="/src/assets/images/aura_record_vault_1794814719910.jpg"
              alt="Minimalist illustration of organized prescription slips, lab reports, and a stethoscope"
              className="h-full"
            />
          </div>
        </div>
      </div>

      {/* Member Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterMember('all')}
          className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap ${
            filterMember === 'all'
              ? 'bg-[#176B61] text-white'
              : 'border border-[#E2E0D8] bg-white text-[#52605C] hover:text-[#1E2725]'
          }`}
        >
          All Members ({documents.length})
        </button>
        {members.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setFilterMember(m.id)}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-sm font-medium whitespace-nowrap ${
              filterMember === m.id
                ? 'bg-[#176B61] text-white'
                : 'border border-[#E2E0D8] bg-white text-[#52605C] hover:text-[#1E2725]'
            }`}
          >
            {m.familyRoleLabel} ({documents.filter((d) => d.memberId === m.id).length})
          </button>
        ))}
      </div>

      {/* Document List */}
      <div className="divide-y divide-[#E2E0D8] rounded-2xl border border-[#E2E0D8] bg-white">
        {filteredDocs.map((doc) => {
          const member = members.find((m) => m.id === doc.memberId);
          const pendingDraft = drafts.find(
            (dr) => dr.documentId === doc.id && dr.status === 'pending_review'
          );

          return (
            <div
              key={doc.id}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="flex items-start gap-3.5 min-w-0">
                <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0EFEA] text-[#176B61]">
                  <FileText className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#6D7A76] tabular-nums">
                    <span className="font-semibold text-[#176B61]">{formatDocType(doc.type)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#1E2725]">
                      {member ? `${member.fullName} (${member.familyRoleLabel})` : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{doc.date}</span>
                  </div>
                  <h2 className="text-lg font-semibold text-[#1E2725] mt-0.5">{doc.title}</h2>
                  <p className="text-sm text-[#52605C] mt-0.5">{doc.summary}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <StatusLabel state={doc.status} />
                {pendingDraft && (
                  <button
                    type="button"
                    onClick={() => onReviewDraftByDocId(doc.id)}
                    className="min-h-[40px] rounded-xl bg-[#B45309] px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-[#92400E] whitespace-nowrap"
                  >
                    Review Extraction
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onViewDocument(doc.id)}
                  className="min-h-[40px] rounded-xl border border-[#E2E0D8] bg-white px-3.5 py-1.5 text-sm font-medium text-[#1E2725] hover:bg-[#F0EFEA] whitespace-nowrap"
                >
                  View Source
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

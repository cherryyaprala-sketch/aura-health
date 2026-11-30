import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Clock,
  FileCheck2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Filter,
  Package,
  Search,
  ShieldCheck,
  Stethoscope,
  User,
  X,
} from 'lucide-react';
import type { DocumentType, ExtractionDraft, FamilyMember, HealthDocument } from '../types/aura';
import { EditorialIllustration, StatusLabel } from '../components/StatusLabel';
import { Badge, Button, Card } from '../components/ui';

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
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMember, setFilterMember] = useState<string>('all');
  const [filterType, setFilterType] = useState<string>('all');

  // Filter & Search Logic
  const filteredDocs = useMemo(() => {
    return documents
      .filter((d) => {
        // Member filter
        if (filterMember !== 'all' && d.memberId !== filterMember) return false;
        // Type filter
        if (filterType !== 'all' && d.type !== filterType) return false;
        // Search query
        if (searchQuery.trim().length > 0) {
          const q = searchQuery.toLowerCase();
          const matchTitle = d.title.toLowerCase().includes(q);
          const matchSummary = d.summary.toLowerCase().includes(q);
          const matchDoctor = d.doctorOrLab?.toLowerCase().includes(q);
          const matchDate = d.date.toLowerCase().includes(q);
          return matchTitle || matchSummary || matchDoctor || matchDate;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [documents, filterMember, filterType, searchQuery]);

  const pendingReviewDrafts = drafts.filter((dr) => dr.status === 'pending_review');

  const formatDocType = (t: DocumentType) => {
    switch (t) {
      case 'prescription':
        return 'Prescription';
      case 'medicine_packaging':
        return 'Medicine Packaging';
      case 'lab_report':
        return 'Lab Report';
      case 'visit_note':
        return 'Doctor Visit Note';
      case 'discharge_summary':
        return 'Discharge Summary';
      case 'manual_note':
        return 'Caregiver Note';
      default:
        return 'Document';
    }
  };

  const getDocTypeIcon = (t: DocumentType) => {
    switch (t) {
      case 'prescription':
        return <FileText className="h-4.5 w-4.5 text-[#176B61]" aria-hidden="true" />;
      case 'medicine_packaging':
        return <Package className="h-4.5 w-4.5 text-[#0E4841]" aria-hidden="true" />;
      case 'lab_report':
        return <FileSpreadsheet className="h-4.5 w-4.5 text-[#0369A1]" aria-hidden="true" />;
      case 'visit_note':
        return <Stethoscope className="h-4.5 w-4.5 text-[#4338CA]" aria-hidden="true" />;
      case 'discharge_summary':
        return <FileCheck2 className="h-4.5 w-4.5 text-[#B45309]" aria-hidden="true" />;
      case 'manual_note':
        return <Clock className="h-4.5 w-4.5 text-[#667772]" aria-hidden="true" />;
    }
  };

  const hasActiveFilters = searchQuery.trim() !== '' || filterMember !== 'all' || filterType !== 'all';

  const clearFilters = () => {
    setSearchQuery('');
    setFilterMember('all');
    setFilterType('all');
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Vault Hero & Intake Action */}
      <div className="rounded-2xl border border-[#E3DFD5] bg-white overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
          <div className="md:col-span-8 p-5 sm:p-7 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-[#E9F2F0] px-2 text-xs font-semibold text-[#0E4841]">
                  <ShieldCheck className="h-3.5 w-3.5 text-[#176B61]" aria-hidden="true" />
                  Private Document Vault
                </span>
                <span className="text-xs text-[#667772]">· Signed Token URL Security</span>
              </div>
              <h1 className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-3xl font-bold tracking-tight text-[#1B2422]">
                Health Records Vault
              </h1>
              <p className="mt-1 text-sm sm:text-base text-[#485652] max-w-xl leading-relaxed">
                Encrypted repository for family prescriptions, diagnostic panels, and clinician visit notes. Extracted fields remain in staging until explicitly reviewed.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                size="md"
                onClick={onOpenAddRecord}
                icon={<FilePlus2 className="h-4 w-4" />}
                className="shadow-sm"
              >
                Add Health Record
              </Button>

              <div className="flex items-center gap-2">
                <Badge variant="neutral">
                  {documents.length} Records
                </Badge>
                {pendingReviewDrafts.length > 0 && (
                  <Badge variant="amber" icon={<AlertTriangle className="h-3 w-3" />}>
                    {pendingReviewDrafts.length} Staged Reviews
                  </Badge>
                )}
              </div>
            </div>
          </div>

          <div className="md:col-span-4 border-t md:border-t-0 md:border-l border-[#E3DFD5] bg-[#F8F7F4] min-h-[160px] md:min-h-0 flex items-center justify-center">
            <EditorialIllustration
              src="/src/assets/images/aura_record_vault_1794814719910.jpg"
              alt="Minimalist illustration of organized prescription slips, lab reports, and a stethoscope"
              className="h-full max-h-[220px]"
            />
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <section aria-label="Search and filter records" className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          {/* Search Box */}
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#667772]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search documents by doctor, medicine, test name, or keyword..."
              aria-label="Search health documents"
              className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white pl-10 pr-9 text-sm text-[#1B2422] placeholder:text-[#667772]/70 focus:outline-none focus:ring-2 focus:ring-[#176B61] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#667772] hover:text-[#1B2422]"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Record Category Filter Dropdown */}
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            aria-label="Filter by document type"
            className="min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 text-sm font-semibold text-[#1B2422] focus:outline-none focus:ring-2 focus:ring-[#176B61]"
          >
            <option value="all">All Document Types</option>
            <option value="prescription">Prescriptions</option>
            <option value="medicine_packaging">Medicine Packaging</option>
            <option value="lab_report">Lab Reports</option>
            <option value="visit_note">Doctor Visit Notes</option>
            <option value="discharge_summary">Discharge Summaries</option>
            <option value="manual_note">Caregiver Notes</option>
          </select>
        </div>

        {/* Member Filter Pills */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="text-xs font-semibold text-[#667772] mr-1 hidden sm:inline">Member:</span>
          <button
            type="button"
            onClick={() => setFilterMember('all')}
            className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
              filterMember === 'all'
                ? 'bg-[#176B61] text-white shadow-xs'
                : 'border border-[#E3DFD5] bg-white text-[#485652] hover:bg-[#F2EFEA] hover:text-[#1B2422]'
            }`}
          >
            All Members ({documents.length})
          </button>
          {members.map((m) => {
            const count = documents.filter((d) => d.memberId === m.id).length;
            const isSelected = filterMember === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setFilterMember(m.id)}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  isSelected
                    ? 'bg-[#176B61] text-white shadow-xs'
                    : 'border border-[#E3DFD5] bg-white text-[#485652] hover:bg-[#F2EFEA] hover:text-[#1B2422]'
                }`}
              >
                {m.familyRoleLabel} · {m.fullName.split(' ')[0]} ({count})
              </button>
            );
          })}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="min-h-[36px] rounded-lg px-2.5 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] transition-colors ml-auto inline-flex items-center gap-1"
            >
              <X className="h-3 w-3" />
              <span>Clear filters</span>
            </button>
          )}
        </div>
      </section>

      {/* Document List */}
      <section aria-label="Document list" className="space-y-3">
        {filteredDocs.length === 0 ? (
          <div className="rounded-2xl border border-[#E3DFD5] bg-white p-8 text-center space-y-3">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-[#F2EFEA] text-[#667772]">
              <Search className="h-6 w-6" aria-hidden="true" />
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#1B2422]">
              No documents match your query
            </h2>
            <p className="text-xs text-[#485652] max-w-sm mx-auto">
              We couldn&apos;t find any records matching the current filters. Try resetting search terms or switching the member filter.
            </p>
            {hasActiveFilters && (
              <Button variant="secondary" size="sm" onClick={clearFilters}>
                Reset all filters
              </Button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-[#E3DFD5] rounded-2xl border border-[#E3DFD5] bg-white shadow-xs overflow-hidden">
            {filteredDocs.map((doc) => {
              const member = members.find((m) => m.id === doc.memberId);
              const pendingDraft = drafts.find(
                (dr) => dr.documentId === doc.id && dr.status === 'pending_review'
              );

              return (
                <div
                  key={doc.id}
                  className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors hover:bg-[#F8F7F4]/50"
                >
                  {/* Left: Document details */}
                  <div className="flex items-start gap-3.5 min-w-0 flex-1">
                    <div className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F2EFEA] border border-[#E3DFD5]">
                      {getDocTypeIcon(doc.type)}
                    </div>

                    <div className="min-w-0 space-y-1">
                      {/* Meta chips */}
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#667772]">
                        <span className="font-semibold text-[#176B61]">
                          {formatDocType(doc.type)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#1B2422]">
                          {member ? `${member.fullName} (${member.familyRoleLabel})` : 'Family Record'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">{doc.date}</span>
                        {doc.doctorOrLab && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[200px]">{doc.doctorOrLab}</span>
                          </>
                        )}
                      </div>

                      {/* Title */}
                      <h2 className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg font-bold text-[#1B2422]">
                        {doc.title}
                      </h2>

                      {/* Summary */}
                      <p className="text-xs sm:text-sm text-[#485652] leading-relaxed line-clamp-2">
                        {doc.summary}
                      </p>

                      {/* Pending Draft Indicator Banner */}
                      {pendingDraft && (
                        <div className="inline-flex items-center gap-1.5 rounded-md bg-[#FEF3C7] px-2.5 py-1 text-xs font-semibold text-[#92400E] border border-[#FDE68A] mt-1">
                          <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Extracted candidate fields need caregiver review</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Actions and Status */}
                  <div className="flex flex-wrap items-center gap-2.5 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-[#E3DFD5]">
                    <StatusLabel state={doc.status} />

                    {pendingDraft && (
                      <Button
                        variant="soft"
                        size="sm"
                        onClick={() => onReviewDraftByDocId(doc.id)}
                        className="bg-[#FEF3C7] text-[#92400E] border-[#FDE68A] hover:bg-[#FDE68A] font-bold"
                      >
                        Review Extraction
                      </Button>
                    )}

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onViewDocument(doc.id)}
                      icon={<FileText className="h-3.5 w-3.5" />}
                    >
                      View Source
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Security Footnote */}
      <div className="rounded-xl border border-[#E3DFD5] bg-[#F8F7F4] p-4 text-xs text-[#667772] space-y-1">
        <div className="flex items-center gap-1.5 font-semibold text-[#1B2422]">
          <ShieldCheck className="h-4 w-4 text-[#176B61]" />
          <span>Private Document Storage Architecture</span>
        </div>
        <p>
          Original files are stored in private Cloud buckets with strict row-level security. Short-lived signed URLs expire after viewing and are never stored in public databases.
        </p>
      </div>
    </div>
  );
}

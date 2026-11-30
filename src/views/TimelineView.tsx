import React, { useEffect, useState } from 'react';
import {
  Activity,
  Calendar,
  FileText,
  FlaskConical,
  Pill,
  Stethoscope,
  X,
} from 'lucide-react';
import type { FamilyMember, TimelineCategory, TimelineEvent } from '../types/aura';
import { StatusLabel } from '../components/StatusLabel';

interface TimelineViewProps {
  members: FamilyMember[];
  timeline: TimelineEvent[];
  onViewSourceDocument: (docId: string) => void;
}

const CATEGORY_OPTIONS: Array<{ id: 'all' | TimelineCategory; label: string }> = [
  { id: 'all', label: 'All Events' },
  { id: 'medication_change', label: 'Medication Changes' },
  { id: 'prescription', label: 'Prescriptions' },
  { id: 'lab_report', label: 'Lab Reports' },
  { id: 'visit', label: 'Visits' },
  { id: 'vital', label: 'Vitals' },
];

export function TimelineView({
  members,
  timeline,
  onViewSourceDocument,
}: TimelineViewProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<'all' | TimelineCategory>('all');
  const [activeEvent, setActiveEvent] = useState<TimelineEvent | null>(null);

  useEffect(() => {
    if (!activeEvent) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveEvent(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeEvent]);

  const filtered = timeline
    .filter((evt) => (selectedMemberId === 'all' ? true : evt.memberId === selectedMemberId))
    .filter((evt) => (selectedCategory === 'all' ? true : evt.category === selectedCategory))
    .sort((a, b) => b.date.localeCompare(a.date));

  const renderCategoryIcon = (cat: TimelineCategory) => {
    switch (cat) {
      case 'medication_change':
      case 'prescription':
        return <Pill className="h-4 w-4" aria-hidden="true" />;
      case 'lab_report':
        return <FlaskConical className="h-4 w-4" aria-hidden="true" />;
      case 'visit':
        return <Stethoscope className="h-4 w-4" aria-hidden="true" />;
      case 'vital':
        return <Activity className="h-4 w-4" aria-hidden="true" />;
      default:
        return <Calendar className="h-4 w-4" aria-hidden="true" />;
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1B2422]">Health Timeline</h1>
        <p className="mt-1 text-[16px] text-[#485652]">
          Chronological record of prescriptions, lab tests, doctor visits, and home vitals with source provenance.
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-[#E3DFD5] bg-white p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedMemberId('all')}
            className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
              selectedMemberId === 'all'
                ? 'bg-[#176B61] text-white shadow-xs'
                : 'bg-[#FBFBF9] text-[#485652] hover:text-[#1B2422]'
            }`}
          >
            All Family
          </button>
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMemberId(m.id)}
              className={`min-h-[38px] rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors whitespace-nowrap ${
                selectedMemberId === m.id
                  ? 'bg-[#176B61] text-white shadow-xs'
                  : 'bg-[#FBFBF9] text-[#485652] hover:text-[#1B2422]'
              }`}
            >
              {m.familyRoleLabel} ({m.fullName.split(' ')[0]})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-[#E3DFD5] pt-3">
          {CATEGORY_OPTIONS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`min-h-[36px] rounded-lg border px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === cat.id
                  ? 'border-[#176B61] bg-[#E8F2F0] text-[#0F4B44]'
                  : 'border-[#E3DFD5] bg-white text-[#485652] hover:text-[#1B2422]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chronological Event Stream */}
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E3DFD5] bg-white p-8 text-center shadow-xs">
          <p className="text-[16px] font-medium text-[#1B2422]">No timeline events match this filter.</p>
          <p className="text-sm text-[#485652] mt-1">Try switching the family member or event category above.</p>
        </div>
      ) : (
        <div className="divide-y divide-[#E3DFD5] rounded-2xl border border-[#E3DFD5] bg-white shadow-xs">
          {filtered.map((evt) => {
            const member = members.find((m) => m.id === evt.memberId);
            return (
              <button
                key={evt.id}
                type="button"
                onClick={() => setActiveEvent(evt)}
                className="w-full text-left p-5 transition-colors hover:bg-[#FBFBF9] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8F2F0] text-[#176B61]">
                    {renderCategoryIcon(evt.category)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#667672] tabular-nums">
                      <span className="font-semibold text-[#1B2422]">
                        {member ? `${member.fullName} (${member.familyRoleLabel})` : 'Family'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{evt.date}</span>
                      <span aria-hidden="true">·</span>
                      <span>{evt.clinicianOrSource}</span>
                    </div>
                    <h2 className="text-lg font-semibold text-[#1B2422] mt-0.5">{evt.title}</h2>
                    <p className="text-sm text-[#485652] mt-1">{evt.summary}</p>
                  </div>
                </div>
                <div className="shrink-0 self-start sm:self-center">
                  <StatusLabel state={evt.verificationState} />
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Event Detail Drawer / Modal */}
      {activeEvent && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="timeline-drawer-title"
        >
          <div className="w-full max-w-xl rounded-t-2xl sm:rounded-2xl border border-[#E3DFD5] bg-white shadow-xl max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between gap-4 border-b border-[#E3DFD5] px-5 py-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <StatusLabel state={activeEvent.verificationState} />
                  <span className="text-xs text-[#667672] tabular-nums">{activeEvent.date}</span>
                </div>
                <h2 id="timeline-drawer-title" className="text-lg font-semibold text-[#1B2422]">
                  {activeEvent.title}
                </h2>
                <p className="text-sm text-[#485652] mt-0.5">{activeEvent.clinicianOrSource}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveEvent(null)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E3DFD5] text-[#485652] hover:text-[#1B2422] transition-colors"
                aria-label="Close event details"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="overflow-y-auto px-5 py-5 space-y-4">
              <p className="text-[16px] text-[#1B2422] leading-relaxed">{activeEvent.summary}</p>
              <div className="rounded-xl border border-[#E3DFD5] bg-[#FBFBF9] p-4 space-y-2">
                <h3 className="text-xs font-semibold text-[#485652]">Recorded Details</h3>
                <ul className="space-y-1.5 text-sm text-[#1B2422]">
                  {activeEvent.details.map((line, i) => (
                    <li key={i}>• {line}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E3DFD5] px-5 py-4 bg-[#FBFBF9] rounded-b-2xl">
              {activeEvent.sourceDocId && (
                <button
                  type="button"
                  onClick={() => {
                    const docId = activeEvent.sourceDocId!;
                    setActiveEvent(null);
                    onViewSourceDocument(docId);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#176B61] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12564E] shadow-xs transition-colors whitespace-nowrap"
                >
                  <FileText className="h-4 w-4" aria-hidden="true" />
                  <span>View Original Source</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveEvent(null)}
                className="inline-flex min-h-[44px] items-center rounded-xl border border-[#E3DFD5] bg-white px-4 py-2 text-sm font-medium text-[#1B2422] hover:bg-[#F3F1EC] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

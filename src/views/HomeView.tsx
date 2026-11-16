import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  CheckCircle2,
  FilePlus2,
  Pill,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  ExtractionDraft,
  FamilyMember,
  Medication,
  TimelineEvent,
} from '../types/aura';
import { calculateFreshness, countActiveConfirmedMeds } from '../lib/clinicalSafety';
import { DEMO_REFERENCE_DATE } from '../data/demoFamily';
import { EditorialIllustration, StatusLabel } from '../components/StatusLabel';

interface HomeViewProps {
  members: FamilyMember[];
  medications: Medication[];
  drafts: ExtractionDraft[];
  timeline: TimelineEvent[];
  onSelectMember: (memberId: string) => void;
  onReviewDraft: (draftId: string) => void;
  onOpenAsk: (presetQuestion?: string) => void;
  onOpenAddRecord: () => void;
  onOpenEmergency: () => void;
  onOpenTimeline: () => void;
}

export function HomeView({
  members,
  medications,
  drafts,
  timeline,
  onSelectMember,
  onReviewDraft,
  onOpenAsk,
  onOpenAddRecord,
  onOpenEmergency,
  onOpenTimeline,
}: HomeViewProps) {
  const pendingDrafts = drafts.filter((d) => d.status === 'pending_review');
  const recentEvents = timeline.slice(0, 3);

  return (
    <div className="space-y-8">
      {/* Calm Status Hero + Custom Illustration */}
      <section className="rounded-2xl border border-[#E2E0D8] bg-white overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div>
              <p className="text-sm font-medium text-[#176B61] mb-2">
                Rao Family Health Memory · Demo Workspace
              </p>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1E2725] leading-tight">
                {pendingDrafts.length === 0
                  ? "Your family's health information is up to date."
                  : `Most records are verified. ${pendingDrafts.length} ${pendingDrafts.length === 1 ? 'update needs' : 'updates need'} your confirmation.`}
              </h1>
              <p className="mt-3 text-[16px] sm:text-[17px] text-[#52605C] max-w-xl leading-relaxed">
                Keep prescriptions, allergies, lab trends, and emergency details organized in one calm place for Dad, Mom, and Anu.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onOpenAddRecord}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#176B61] px-5 py-2.5 text-[15px] font-semibold text-white transition-colors hover:bg-[#12564E] whitespace-nowrap"
              >
                <FilePlus2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Add health record</span>
              </button>

              <button
                type="button"
                onClick={onOpenEmergency}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2.5 text-[15px] font-semibold text-[#991B1B] transition-colors hover:bg-[#FEE2E2] whitespace-nowrap"
              >
                <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Emergency Card</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#E2E0D8] bg-[#F7F7F4] min-h-[200px]">
            <EditorialIllustration
              src="/src/assets/images/aura_family_care_1794814745614.jpg"
              alt="Editorial illustration of an Indian multi-generational family reviewing health records together"
              className="lg:h-full"
            />
          </div>
        </div>
      </section>

      {/* Ask AURA Prominent Search Entry (NOT a chat-heavy clone) */}
      <section aria-labelledby="ask-entry-heading">
        <div className="rounded-2xl border border-[#E2E0D8] bg-white p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
            <h2 id="ask-entry-heading" className="text-lg font-semibold text-[#1E2725]">
              Ask AURA about your family&apos;s records
            </h2>
            <span className="text-xs text-[#6D7A76]">
              Answers cite saved documents only · Never gives medical advice
            </span>
          </div>

          <button
            type="button"
            onClick={() => onOpenAsk()}
            className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-xl border border-[#C9C6BC] bg-[#F7F7F4] px-4 py-3 text-left text-[16px] text-[#52605C] transition-colors hover:border-[#176B61] hover:bg-white"
          >
            <span className="flex items-center gap-3 min-w-0">
              <Search className="h-5 w-5 text-[#176B61] shrink-0" aria-hidden="true" />
              <span className="truncate">
                Ask e.g. &ldquo;What medicines does Dad take?&rdquo; or &ldquo;What changed recently?&rdquo;
              </span>
            </span>
            <ArrowRight className="h-4 w-4 text-[#176B61] shrink-0" aria-hidden="true" />
          </button>

          <div className="mt-3 flex flex-wrap gap-2">
            {[
              'What medicines does Dad take?',
              'What changed recently?',
              "When was Mom's last blood test?",
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onOpenAsk(q)}
                className="min-h-[38px] rounded-lg border border-[#E2E0D8] bg-[#F7F7F4] px-3 py-1.5 text-sm font-medium text-[#1E2725] transition-colors hover:border-[#176B61] hover:bg-[#E8F2F0] hover:text-[#0F4B44] whitespace-nowrap"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Needs Your Attention (Meaningful Actionable Tasks Only) */}
      <section aria-labelledby="attention-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="attention-heading" className="text-xl font-semibold text-[#1E2725]">
            Needs your attention
          </h2>
          <span className="text-sm text-[#52605C] tabular-nums">
            {pendingDrafts.length} {pendingDrafts.length === 1 ? 'task' : 'tasks'}
          </span>
        </div>

        {pendingDrafts.length === 0 ? (
          <div className="flex items-center gap-3 rounded-2xl border border-[#E2E0D8] bg-white p-5">
            <CheckCircle2 className="h-5 w-5 text-[#176B61] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[16px] font-medium text-[#1E2725]">
                All extracted records have been reviewed and confirmed.
              </p>
              <p className="text-sm text-[#52605C]">
                New uploads or prescription changes will appear here for verification.
              </p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pendingDrafts.map((draft) => {
              const member = members.find((m) => m.id === draft.memberId);
              const needsCount = draft.fields.filter((f) => f.state === 'needs_review').length;
              return (
                <button
                  key={draft.id}
                  type="button"
                  onClick={() => onReviewDraft(draft.id)}
                  className="group flex flex-col justify-between gap-4 rounded-2xl border border-[#F59E0B]/60 bg-white p-5 text-left transition-colors hover:border-[#B45309] hover:bg-[#FFFBEB]/40"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <StatusLabel state="needs_confirmation" />
                      <span className="text-xs text-[#6D7A76] tabular-nums">{draft.createdAt}</span>
                    </div>
                    <h3 className="text-lg font-semibold text-[#1E2725] group-hover:text-[#92400E]">
                      {draft.attentionSummary}
                    </h3>
                    <p className="text-sm text-[#52605C]">
                      {member ? `${member.fullName} (${member.familyRoleLabel})` : ''} · {draft.documentTitle}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E2E0D8] pt-3 text-sm font-semibold text-[#92400E]">
                    <span>
                      Review {needsCount} {needsCount === 1 ? 'field' : 'fields'} before saving
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Family Members Compact Cards */}
      <section aria-labelledby="family-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="family-heading" className="text-xl font-semibold text-[#1E2725]">
            Family profiles
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {members.map((member) => {
            const memberPending = pendingDrafts.some((d) => d.memberId === member.id);
            const freshness = calculateFreshness(
              member.lastVerifiedAt,
              memberPending || member.allergyStatus === 'unknown_needs_confirmation',
              DEMO_REFERENCE_DATE
            );
            const activeMedCount = countActiveConfirmedMeds(medications, member.id);

            return (
              <button
                key={member.id}
                type="button"
                onClick={() => onSelectMember(member.id)}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E0D8] bg-white p-5 text-left transition-colors hover:border-[#176B61]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-[#176B61]">
                        {member.familyRoleLabel}
                      </span>
                      <h3 className="text-lg font-semibold text-[#1E2725] mt-0.5">
                        {member.fullName}
                      </h3>
                    </div>
                    <span className="font-mono text-sm font-semibold text-[#1E2725] rounded-lg border border-[#E2E0D8] bg-[#F7F7F4] px-2.5 py-1 tabular-nums">
                      {member.bloodGroup}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm text-[#52605C] tabular-nums">
                    {member.age} yrs · {activeMedCount} active {activeMedCount === 1 ? 'medicine' : 'medicines'}
                  </p>

                  <div className="mt-3 space-y-1.5">
                    {member.allergyStatus === 'known' && member.allergies.length > 0 && (
                      <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#991B1B]">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Allergy: {member.allergies.map((a) => a.allergen).join(', ')}</span>
                      </p>
                    )}
                    {member.allergyStatus === 'unknown_needs_confirmation' && (
                      <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#92400E]">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Allergy status needs confirmation</span>
                      </p>
                    )}
                    {member.allergyStatus === 'none_known' && (
                      <p className="text-sm text-[#52605C]">No critical alerts</p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#E2E0D8] pt-3 text-xs">
                  <span
                    className={`font-medium ${
                      freshness.tone === 'amber'
                        ? 'text-[#92400E]'
                        : freshness.tone === 'teal'
                          ? 'text-[#176B61]'
                          : 'text-[#52605C]'
                    }`}
                  >
                    {freshness.label} · {freshness.detail}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#52605C]" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Health Timeline Preview */}
      <section aria-labelledby="recent-timeline-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="recent-timeline-heading" className="text-xl font-semibold text-[#1E2725]">
            Recent activity
          </h2>
          <button
            type="button"
            onClick={onOpenTimeline}
            className="text-sm font-semibold text-[#176B61] hover:underline"
          >
            View full timeline
          </button>
        </div>

        <div className="divide-y divide-[#E2E0D8] rounded-2xl border border-[#E2E0D8] bg-white">
          {recentEvents.map((evt) => {
            const member = members.find((m) => m.id === evt.memberId);
            return (
              <div key={evt.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:px-5">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F0EFEA] text-[#176B61]">
                    {evt.category === 'medication_change' ? (
                      <Pill className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#6D7A76] tabular-nums">
                      <span className="font-semibold text-[#1E2725]">
                        {member?.familyRoleLabel || 'Family'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{evt.date}</span>
                      <span aria-hidden="true">·</span>
                      <span>{evt.clinicianOrSource}</span>
                    </div>
                    <p className="text-[16px] font-medium text-[#1E2725] mt-0.5">{evt.title}</p>
                    <p className="text-sm text-[#52605C] mt-0.5">{evt.summary}</p>
                  </div>
                </div>
                <div className="shrink-0 self-start sm:self-center">
                  <StatusLabel state={evt.verificationState} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

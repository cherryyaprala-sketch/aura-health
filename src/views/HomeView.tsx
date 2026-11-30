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
  Sparkles,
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
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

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
      {/* Calm Status Hero + Custom Editorial Illustration */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-white overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <Badge variant="teal" icon={<Sparkles className="h-3 w-3" />}>
                Rao Family Health Memory · Caregiver Workspace
              </Badge>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1B2422] leading-tight font-['Plus_Jakarta_Sans'] tracking-tight">
                {pendingDrafts.length === 0
                  ? "Your family's health information is organized and up to date."
                  : `Most records are verified. ${pendingDrafts.length} ${
                      pendingDrafts.length === 1 ? 'update needs' : 'updates need'
                    } your confirmation.`}
              </h1>
              <p className="text-[16px] text-[#485652] max-w-xl leading-relaxed">
                Prescriptions, verified allergies, lab trends, and 1-tap emergency medical profiles organized in one calm place for Dad, Mom, and Anu.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button
                variant="primary"
                size="lg"
                onClick={onOpenAddRecord}
                icon={<FilePlus2 className="h-4 w-4" />}
              >
                Add health record
              </Button>

              <Button
                variant="emergencySoft"
                size="lg"
                onClick={onOpenEmergency}
                icon={<ShieldAlert className="h-4 w-4" />}
              >
                Emergency Health Card
              </Button>
            </div>
          </div>

          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#E3DFD5] bg-[#F8F7F4] min-h-[220px] max-h-[340px] overflow-hidden flex items-center justify-center">
            <EditorialIllustration
              src="/src/assets/images/aura_family_care_1794814745614.jpg"
              alt="Editorial illustration of an Indian multi-generational family reviewing health records together"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Ask AURA Search & Discover Entry (Explicit navigation affordance) */}
      <section aria-labelledby="ask-entry-heading">
        <div className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 shadow-xs space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
            <h2 id="ask-entry-heading" className="text-lg font-bold text-[#1B2422] font-['Plus_Jakarta_Sans']">
              Search Records &amp; Ask AURA
            </h2>
            <span className="text-xs text-[#667772]">
              Verified source document citations only · Zero medical advice or unverified claims
            </span>
          </div>

          {/* Search Trigger Button (Clearly behaves as a navigation launcher) */}
          <button
            type="button"
            onClick={() => onOpenAsk()}
            className="w-full min-h-[52px] flex items-center justify-between gap-3 rounded-xl border border-[#C9C4B7] bg-[#F8F7F4] px-4 py-3 text-left text-[15px] sm:text-[16px] text-[#485652] transition-all hover:border-[#176B61] hover:bg-white hover:text-[#1B2422] focus-visible:outline-2 focus-visible:outline-[#176B61]"
            aria-label="Open Ask AURA clinical intelligence search"
          >
            <span className="flex items-center gap-3 min-w-0">
              <Search className="h-5 w-5 text-[#176B61] shrink-0" aria-hidden="true" />
              <span className="truncate">
                Search medicines, lab values, or ask a question about Dad, Mom, or Anu...
              </span>
            </span>
            <div className="flex items-center gap-1.5 text-xs font-semibold text-[#176B61] shrink-0">
              <span className="hidden sm:inline">Search</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </button>

          {/* Quick Query Pills */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs font-semibold text-[#667772] mr-1">Suggested:</span>
            {[
              'What medicines does Dad take?',
              'What changed recently?',
              "When was Mom's last blood test?",
            ].map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => onOpenAsk(q)}
                className="min-h-[36px] rounded-lg border border-[#E3DFD5] bg-[#F8F7F4] px-3 py-1 text-xs sm:text-sm font-medium text-[#1B2422] transition-colors hover:border-[#176B61] hover:bg-[#E9F2F0] hover:text-[#0E4841] whitespace-nowrap"
              >
                {q}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Needs Your Attention (Actionable Staged Tasks) */}
      <section aria-labelledby="attention-heading">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 id="attention-heading" className="text-xl font-bold text-[#1B2422] font-['Plus_Jakarta_Sans']">
              Needs your attention
            </h2>
            <Badge variant={pendingDrafts.length > 0 ? 'amber' : 'teal'}>
              {pendingDrafts.length} {pendingDrafts.length === 1 ? 'task' : 'tasks'}
            </Badge>
          </div>
        </div>

        {pendingDrafts.length === 0 ? (
          <div className="flex items-center gap-3.5 rounded-2xl border border-[#E3DFD5] bg-white p-5 shadow-xs">
            <CheckCircle2 className="h-6 w-6 text-[#176B61] shrink-0" aria-hidden="true" />
            <div>
              <p className="text-[16px] font-semibold text-[#1B2422]">
                All extracted records have been reviewed and confirmed.
              </p>
              <p className="text-sm text-[#485652] mt-0.5">
                New uploads or prescription changes will appear here for human verification before entering emergency profiles.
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
                  className="group flex flex-col justify-between gap-4 rounded-2xl border border-[#F59E0B]/70 bg-white p-5 text-left transition-all hover:border-[#B45309] hover:bg-[#FFFBEB]/30 hover:shadow-xs focus-visible:outline-2 focus-visible:outline-[#B45309]"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <StatusLabel state="needs_confirmation" />
                      <span className="text-xs text-[#667772] tabular-nums font-mono">{draft.createdAt}</span>
                    </div>
                    <h3 className="text-lg font-bold text-[#1B2422] group-hover:text-[#92400E] font-['Plus_Jakarta_Sans']">
                      {draft.attentionSummary}
                    </h3>
                    <p className="text-sm text-[#485652]">
                      {member ? `${member.fullName} (${member.familyRoleLabel})` : ''} · {draft.documentTitle}
                    </p>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E3DFD5] pt-3 text-sm font-semibold text-[#92400E]">
                    <span>
                      Review {needsCount} {needsCount === 1 ? 'field' : 'fields'} before saving
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Family Profiles Compact Grid */}
      <section aria-labelledby="family-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="family-heading" className="text-xl font-bold text-[#1B2422] font-['Plus_Jakarta_Sans']">
            Family health profiles
          </h2>
          <span className="text-xs text-[#485652]">{members.length} members monitored</span>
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
                className="group flex flex-col justify-between gap-4 rounded-2xl border border-[#E3DFD5] bg-white p-5 text-left transition-all hover:border-[#176B61] hover:shadow-xs focus-visible:outline-2 focus-visible:outline-[#176B61]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#176B61]">
                        {member.familyRoleLabel}
                      </span>
                      <h3 className="text-lg font-bold text-[#1B2422] mt-0.5 font-['Plus_Jakarta_Sans']">
                        {member.fullName}
                      </h3>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#1B2422] rounded-lg border border-[#E3DFD5] bg-[#F8F7F4] px-2.5 py-1 tabular-nums">
                      {member.bloodGroup}
                    </span>
                  </div>

                  <p className="mt-1.5 text-sm text-[#485652] tabular-nums">
                    {member.age} yrs · <strong className="text-[#1B2422] font-semibold">{activeMedCount}</strong> active {activeMedCount === 1 ? 'medicine' : 'medicines'}
                  </p>

                  <div className="mt-3 space-y-1.5">
                    {member.allergyStatus === 'known' && member.allergies.length > 0 && (
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] px-2 py-1 rounded-md">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Allergy: {member.allergies.map((a) => a.allergen).join(', ')}</span>
                      </p>
                    )}
                    {member.allergyStatus === 'unknown_needs_confirmation' && (
                      <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] px-2 py-1 rounded-md">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Allergy unconfirmed</span>
                      </p>
                    )}
                    {member.allergyStatus === 'none_known' && (
                      <p className="text-xs text-[#485652] flex items-center gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5 text-[#176B61]" />
                        <span>No known drug allergies</span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between border-t border-[#E3DFD5] pt-3 text-xs">
                  <span
                    className={`font-semibold ${
                      freshness.tone === 'amber'
                        ? 'text-[#92400E]'
                        : freshness.tone === 'teal'
                          ? 'text-[#176B61]'
                          : 'text-[#485652]'
                    }`}
                  >
                    {freshness.label} · {freshness.detail}
                  </span>
                  <ArrowRight className="h-4 w-4 text-[#485652] transition-transform group-hover:translate-x-0.5 group-hover:text-[#176B61]" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Health Timeline Preview */}
      <section aria-labelledby="recent-timeline-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="recent-timeline-heading" className="text-xl font-bold text-[#1B2422] font-['Plus_Jakarta_Sans']">
            Recent activity
          </h2>
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenTimeline}
            icon={<ArrowRight className="h-3.5 w-3.5" />}
            iconPosition="right"
          >
            View full timeline
          </Button>
        </div>

        <div className="divide-y divide-[#E3DFD5] rounded-2xl border border-[#E3DFD5] bg-white shadow-xs">
          {recentEvents.map((evt) => {
            const member = members.find((m) => m.id === evt.memberId);
            return (
              <div
                key={evt.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:px-5 hover:bg-[#F8F7F4]/50 transition-colors"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E9F2F0] text-[#176B61]">
                    {evt.category === 'medication_change' ? (
                      <Pill className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Calendar className="h-4 w-4" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#667772] tabular-nums">
                      <span className="font-bold text-[#1B2422]">
                        {member?.familyRoleLabel || 'Family'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{evt.date}</span>
                      <span aria-hidden="true">·</span>
                      <span>{evt.clinicianOrSource}</span>
                    </div>
                    <p className="text-[15px] sm:text-[16px] font-semibold text-[#1B2422] mt-0.5">
                      {evt.title}
                    </p>
                    <p className="text-sm text-[#485652] mt-0.5 leading-relaxed">{evt.summary}</p>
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

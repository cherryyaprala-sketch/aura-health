import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  ShieldAlert,
} from 'lucide-react';
import type { ExtractionDraft, FamilyMember, Medication } from '../types/aura';
import { calculateFreshness, countActiveConfirmedMeds } from '../lib/clinicalSafety';
import { DEMO_REFERENCE_DATE } from '../data/demoFamily';

interface FamilyViewProps {
  members: FamilyMember[];
  medications: Medication[];
  drafts: ExtractionDraft[];
  onSelectMember: (memberId: string) => void;
  onOpenEmergencyForMember: (memberId: string) => void;
  onOpenDoctorBrief: (memberId: string) => void;
}

export function FamilyView({
  members,
  medications,
  drafts,
  onSelectMember,
  onOpenEmergencyForMember,
  onOpenDoctorBrief,
}: FamilyViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1E2725]">Family Members</h1>
          <p className="mt-1 text-[16px] text-[#52605C]">
            Verified health identities, allergy alerts, and active medication counts for the Rao family.
          </p>
        </div>
      </div>

      <div className="space-y-4">
        {members.map((member) => {
          const activeMeds = countActiveConfirmedMeds(medications, member.id);
          const pendingMeds = medications.filter(
            (m) => m.memberId === member.id && m.status === 'needs_confirmation'
          ).length;
          const hasPendingDraft = drafts.some(
            (d) => d.memberId === member.id && d.status === 'pending_review'
          );
          const freshness = calculateFreshness(
            member.lastVerifiedAt,
            hasPendingDraft || member.allergyStatus === 'unknown_needs_confirmation',
            DEMO_REFERENCE_DATE
          );

          return (
            <article
              key={member.id}
              className="rounded-2xl border border-[#E2E0D8] bg-white p-5 sm:p-6"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-xl font-bold text-[#1E2725]">
                      {member.fullName}
                    </h2>
                    <span className="text-sm font-medium text-[#52605C]">
                      {member.familyRoleLabel} · {member.age} yrs · Blood Group {member.bloodGroup}
                    </span>
                  </div>

                  {/* Critical Allergy & Condition Signals */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    {member.allergyStatus === 'known' &&
                      member.allergies.map((alg) => (
                        <span
                          key={alg.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-1 text-sm font-semibold text-[#991B1B]"
                        >
                          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                          <span>
                            {alg.severity} Allergy: {alg.allergen}
                          </span>
                        </span>
                      ))}

                    {member.allergyStatus === 'unknown_needs_confirmation' && (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#F59E0B] bg-[#FEF3C7] px-2.5 py-1 text-sm font-semibold text-[#92400E]">
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>Allergy status unknown — needs confirmation</span>
                      </span>
                    )}

                    {member.allergyStatus === 'none_known' && (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E8F2F0] px-2.5 py-1 text-sm font-medium text-[#0F4B44]">
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>No critical alerts</span>
                      </span>
                    )}

                    {member.conditions.map((cond) => (
                      <span
                        key={cond.id}
                        className="inline-flex items-center rounded-md border border-[#E2E0D8] bg-[#F7F7F4] px-2.5 py-1 text-sm font-medium text-[#1E2725]"
                      >
                        {cond.name}
                      </span>
                    ))}
                  </div>

                  {/* Quiet Metadata Row */}
                  <div className="flex flex-wrap items-center gap-3 text-sm text-[#52605C] tabular-nums">
                    <span>
                      <strong className="font-semibold text-[#1E2725]">{activeMeds}</strong> active{' '}
                      {activeMeds === 1 ? 'medicine' : 'medicines'}
                    </span>
                    {pendingMeds > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#92400E]">
                          {pendingMeds} pending review
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      Data freshness:{' '}
                      <strong
                        className={
                          freshness.tone === 'amber' ? 'text-[#92400E]' : 'text-[#176B61]'
                        }
                      >
                        {freshness.label}
                      </strong>{' '}
                      (verified {member.lastVerifiedAt})
                    </span>
                  </div>
                </div>

                {/* Clear Action Buttons */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenEmergencyForMember(member.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 py-2 text-sm font-semibold text-[#991B1B] hover:bg-[#FEE2E2] whitespace-nowrap"
                  >
                    <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>Emergency</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenDoctorBrief(member.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E2E0D8] bg-white px-3.5 py-2 text-sm font-medium text-[#1E2725] hover:bg-[#F0EFEA] whitespace-nowrap"
                  >
                    <ClipboardList className="h-4 w-4 shrink-0 text-[#176B61]" aria-hidden="true" />
                    <span>Doctor Brief</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onSelectMember(member.id)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#176B61] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12564E] whitespace-nowrap"
                  >
                    <span>Open Profile</span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

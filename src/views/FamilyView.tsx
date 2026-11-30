import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardList,
  Edit3,
  ShieldAlert,
  UserPlus,
} from 'lucide-react';
import type { ExtractionDraft, FamilyMember, Medication } from '../types/aura';
import { calculateFreshness, countActiveConfirmedMeds } from '../lib/clinicalSafety';
import { DEMO_REFERENCE_DATE } from '../data/demoFamily';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';

interface FamilyViewProps {
  members: FamilyMember[];
  medications: Medication[];
  drafts: ExtractionDraft[];
  onSelectMember: (memberId: string) => void;
  onOpenEmergencyForMember: (memberId: string) => void;
  onOpenDoctorBrief: (memberId: string) => void;
  onOpenAddMember?: () => void;
  onEditMember?: (member: FamilyMember) => void;
}

export function FamilyView({
  members,
  medications,
  drafts,
  onSelectMember,
  onOpenEmergencyForMember,
  onOpenDoctorBrief,
  onOpenAddMember,
  onEditMember,
}: FamilyViewProps) {
  return (
    <div className="space-y-6">
      {/* View Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#1B2422] font-['Plus_Jakarta_Sans'] tracking-tight">
            Family Members
          </h1>
          <p className="mt-1 text-[16px] text-[#485652] leading-relaxed">
            Verified health identities, critical allergy alerts, and active prescriptions for the Rao family.
          </p>
        </div>

        {onOpenAddMember && (
          <Button
            variant="primary"
            size="md"
            onClick={onOpenAddMember}
            icon={<UserPlus className="h-4 w-4" />}
            className="shrink-0 self-start sm:self-auto font-bold shadow-xs"
          >
            Add Family Member
          </Button>
        )}
      </div>

      {/* Member Cards Roster */}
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
              className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 shadow-xs hover:border-[#C9C4B7] transition-all"
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                <div className="space-y-3 min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="text-xl font-bold text-[#1B2422] font-['Plus_Jakarta_Sans'] tracking-tight">
                      {member.fullName}
                    </h2>
                    <Badge variant="teal">{member.familyRoleLabel}</Badge>
                    <span className="text-sm font-medium text-[#485652] tabular-nums">
                      {member.age} yrs · Blood Group <strong className="font-mono text-[#1B2422]">{member.bloodGroup}</strong>
                    </span>
                  </div>

                  {/* Critical Allergy & Condition Badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    {member.allergyStatus === 'known' &&
                      member.allergies.map((alg) => (
                        <span
                          key={alg.id}
                          className="inline-flex items-center gap-1.5 rounded-md border border-[#FCA5A5] bg-[#FEF2F2] px-2.5 py-1 text-xs font-bold text-[#991B1B]"
                        >
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {alg.severity} Allergy: {alg.allergen}
                          </span>
                        </span>
                      ))}

                    {member.allergyStatus === 'unknown_needs_confirmation' && (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold text-[#92400E]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Allergy status unknown — needs confirmation</span>
                      </span>
                    )}

                    {member.allergyStatus === 'none_known' && (
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#C2DFD9] bg-[#E9F2F0] px-2.5 py-1 text-xs font-semibold text-[#0E4841]">
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#176B61]" aria-hidden="true" />
                        <span>No known drug allergies (Verified)</span>
                      </span>
                    )}

                    {member.conditions.map((cond) => (
                      <span
                        key={cond.id}
                        className="inline-flex items-center rounded-md border border-[#E3DFD5] bg-[#F8F7F4] px-2.5 py-1 text-xs font-medium text-[#1B2422]"
                      >
                        {cond.name}
                      </span>
                    ))}
                  </div>

                  {/* Clinical Metadata Row */}
                  <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm text-[#485652] tabular-nums">
                    <span>
                      <strong className="font-semibold text-[#1B2422]">{activeMeds}</strong> active{' '}
                      {activeMeds === 1 ? 'medicine' : 'medicines'}
                    </span>
                    {pendingMeds > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-[#92400E]">
                          {pendingMeds} pending review
                        </span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>
                      Freshness:{' '}
                      <strong
                        className={`font-semibold ${
                          freshness.tone === 'amber' ? 'text-[#92400E]' : 'text-[#176B61]'
                        }`}
                      >
                        {freshness.label}
                      </strong>{' '}
                      <span className="font-mono text-xs">(verified {member.lastVerifiedAt})</span>
                    </span>
                  </div>
                </div>

                {/* Coherent Action Button Group */}
                <div className="flex flex-wrap items-center gap-2.5 shrink-0 pt-2 lg:pt-0">
                  <Button
                    variant="emergencySoft"
                    size="sm"
                    onClick={() => onOpenEmergencyForMember(member.id)}
                    icon={<ShieldAlert className="h-4 w-4 shrink-0" />}
                  >
                    Emergency
                  </Button>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => onOpenDoctorBrief(member.id)}
                    icon={<ClipboardList className="h-4 w-4 shrink-0 text-[#176B61]" />}
                  >
                    Doctor Brief
                  </Button>

                  {onEditMember && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => onEditMember(member)}
                      icon={<Edit3 className="h-4 w-4 shrink-0 text-[#176B61]" />}
                    >
                      Edit
                    </Button>
                  )}

                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onSelectMember(member.id)}
                    icon={<ArrowRight className="h-4 w-4 shrink-0" />}
                    iconPosition="right"
                  >
                    Open Profile
                  </Button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

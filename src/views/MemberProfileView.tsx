import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FilePlus2,
  FileText,
  Phone,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
  TimelineEvent,
} from '../types/aura';
import { StatusLabel } from '../components/StatusLabel';

interface MemberProfileViewProps {
  member: FamilyMember;
  medications: Medication[];
  documents: HealthDocument[];
  labs: LabMetric[];
  timeline: TimelineEvent[];
  onBack: () => void;
  onOpenEmergency: (memberId: string) => void;
  onAskAboutMember: (member: FamilyMember) => void;
  onAddRecordForMember: (memberId: string) => void;
  onOpenDoctorBrief: (memberId: string) => void;
  onViewDocument: (docId: string) => void;
  onConfirmNoAllergies: (memberId: string) => void;
  onEditMember?: (member: FamilyMember) => void;
}

type ProfileSubTab = 'overview' | 'timeline' | 'medicines' | 'reports' | 'visits';

export function MemberProfileView({
  member,
  medications,
  documents,
  labs,
  timeline,
  onBack,
  onOpenEmergency,
  onAskAboutMember,
  onAddRecordForMember,
  onOpenDoctorBrief,
  onViewDocument,
  onConfirmNoAllergies,
  onEditMember,
}: MemberProfileViewProps) {
  const [subTab, setSubTab] = useState<ProfileSubTab>('overview');

  const memberMeds = medications.filter((m) => m.memberId === member.id);
  const activeMeds = memberMeds.filter((m) => m.status === 'active');
  const pendingMeds = memberMeds.filter((m) => m.status === 'needs_confirmation');
  const historicalMeds = memberMeds.filter((m) => m.status === 'historical');
  const memberDocs = documents.filter((d) => d.memberId === member.id);
  const memberLabs = labs.filter((l) => l.memberId === member.id);
  const memberTimeline = timeline.filter((t) => t.memberId === member.id);
  const visitEvents = memberTimeline.filter((t) => t.category === 'visit' || t.category === 'prescription');

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#485652] hover:text-[#1B2422] transition-colors"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to Family</span>
      </button>

      {/* Health Identity Header */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-7 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-semibold text-[#176B61]">{member.familyRoleLabel}</span>
              <span className="text-sm text-[#667672] tabular-nums">
                Last verified {member.lastVerifiedAt}
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-3">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1B2422]">{member.fullName}</h1>
              <span className="text-[16px] text-[#485652] tabular-nums">
                {member.age} yrs · Blood Group <strong className="text-[#1B2422]">{member.bloodGroup}</strong>
              </span>
            </div>

            {/* Allergies & Important Conditions */}
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {member.allergyStatus === 'known' &&
                member.allergies.map((alg) => (
                  <div
                    key={alg.id}
                    className="inline-flex items-center gap-2 rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-1.5 text-sm font-semibold text-[#991B1B]"
                  >
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {alg.severity} Allergy: {alg.allergen}
                    </span>
                    <StatusLabel state={alg.verificationState} compact />
                  </div>
                ))}

              {member.allergyStatus === 'unknown_needs_confirmation' && (
                <div className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-[#F59E0B] bg-[#FEF3C7] px-3 py-1.5 text-sm font-medium text-[#92400E]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Allergy status unknown — confirm before emergency</span>
                  <StatusLabel state="unknown" compact />
                  <button
                    type="button"
                    onClick={() => onConfirmNoAllergies(member.id)}
                    className="rounded-md bg-[#92400E] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#78350F]"
                  >
                    Mark no known allergies
                  </button>
                </div>
              )}

              {member.allergyStatus === 'none_known' && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#E8F2F0] px-3 py-1.5 text-sm font-medium text-[#0F4B44]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>No known drug allergies (Verified)</span>
                </span>
              )}

              {member.conditions.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3DFD5] bg-[#FBFBF9] px-3 py-1.5 text-sm font-medium text-[#1B2422]"
                >
                  <span>{c.name}</span>
                  {c.sinceYear && <span className="text-xs text-[#667672]">since {c.sinceYear}</span>}
                </span>
              ))}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenEmergency(member.id)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B91C1C] px-4 py-2 text-sm font-semibold text-white hover:bg-[#991B1B] shadow-xs transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Emergency</span>
            </button>

            <button
              type="button"
              onClick={() => onAskAboutMember(member)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E3DFD5] bg-white px-4 py-2 text-sm font-medium text-[#1B2422] hover:border-[#176B61] hover:bg-[#FBFBF9] transition-colors whitespace-nowrap"
            >
              <Search className="h-4 w-4 shrink-0 text-[#176B61]" aria-hidden="true" />
              <span>Ask about {member.familyRoleLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => onAddRecordForMember(member.id)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#176B61] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12564E] shadow-xs transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Add record</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenDoctorBrief(member.id)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E3DFD5] bg-[#FBFBF9] px-4 py-2 text-sm font-medium text-[#1B2422] hover:bg-[#F3F1EC] transition-colors whitespace-nowrap"
            >
              <ClipboardList className="h-4 w-4 shrink-0 text-[#176B61]" aria-hidden="true" />
              <span>Doctor Brief</span>
            </button>

            {onEditMember && (
              <button
                type="button"
                onClick={() => onEditMember(member)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E3DFD5] bg-white px-4 py-2 text-sm font-medium text-[#1B2422] hover:bg-[#FBFBF9] hover:border-[#176B61] transition-colors whitespace-nowrap"
              >
                <Edit3 className="h-4 w-4 shrink-0 text-[#176B61]" aria-hidden="true" />
                <span>Edit Profile</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div
          className="mt-6 flex items-center gap-1 overflow-x-auto border-t border-[#E3DFD5] pt-4"
          role="tablist"
          aria-label="Member profile sections"
        >
          {(
            [
              { id: 'overview', label: 'Overview' },
              { id: 'timeline', label: `Timeline (${memberTimeline.length})` },
              { id: 'medicines', label: `Medicines (${memberMeds.length})` },
              { id: 'reports', label: `Reports (${memberDocs.length})` },
              { id: 'visits', label: `Visits (${visitEvents.length})` },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(tab.id)}
                className={`min-h-[40px] rounded-lg px-3.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#176B61] text-white shadow-xs'
                    : 'text-[#485652] hover:bg-[#F3F1EC] hover:text-[#1B2422]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Sub-tab Panels */}
      {subTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-6">
            {/* Active Medicines Snapshot */}
            <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-[#1B2422]">Active Medicines</h2>
                <button
                  type="button"
                  onClick={() => setSubTab('medicines')}
                  className="text-sm font-semibold text-[#176B61] hover:underline"
                >
                  Manage medicines
                </button>
              </div>
              {activeMeds.length === 0 ? (
                <p className="text-sm text-[#485652]">No regular daily medications on file.</p>
              ) : (
                <div className="divide-y divide-[#E3DFD5]">
                  {activeMeds.map((med) => (
                    <div key={med.id} className="py-3 first:pt-0 last:pb-0 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-[16px] font-semibold text-[#1B2422]">
                          {med.name} <span className="font-normal text-[#485652]">{med.dose}</span>
                        </p>
                        <p className="text-sm text-[#485652]">
                          {med.frequency}
                          {med.timingNotes ? ` · ${med.timingNotes}` : ''}
                        </p>
                      </div>
                      <StatusLabel state={med.verificationState} />
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Recent Timeline Preview */}
            <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-[#1B2422]">Timeline Preview</h2>
                <button
                  type="button"
                  onClick={() => setSubTab('timeline')}
                  className="text-sm font-semibold text-[#176B61] hover:underline"
                >
                  See all
                </button>
              </div>
              <div className="space-y-4">
                {memberTimeline.slice(0, 3).map((evt) => (
                  <div key={evt.id} className="rounded-xl border border-[#E3DFD5] bg-[#FBFBF9] p-4">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs text-[#667672] tabular-nums">
                        {evt.date} · {evt.clinicianOrSource}
                      </span>
                      <StatusLabel state={evt.verificationState} />
                    </div>
                    <p className="text-[16px] font-semibold text-[#1B2422]">{evt.title}</p>
                    <p className="text-sm text-[#485652] mt-1">{evt.summary}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Lab Trends Table */}
            <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 shadow-xs">
              <h2 className="text-lg font-semibold text-[#1B2422] mb-3">Recent Lab Results</h2>
              {memberLabs.length === 0 ? (
                <p className="text-sm text-[#485652]">No lab measurements logged yet.</p>
              ) : (
                <div className="space-y-3">
                  {memberLabs.map((lab) => (
                    <div key={lab.id} className="rounded-xl border border-[#E3DFD5] p-3.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-[#1B2422]">{lab.testName}</span>
                        <span className="font-mono text-[16px] font-semibold text-[#1B2422] tabular-nums">
                          {lab.value} {lab.unit}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#667672] tabular-nums">
                        <span>
                          {lab.measuredAt} · Ref {lab.referenceRange} ({lab.flag})
                        </span>
                        <StatusLabel state={lab.verificationState} compact />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Primary Doctor & Emergency Contact */}
            <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 space-y-4 shadow-xs">
              <h2 className="text-lg font-semibold text-[#1B2422]">Care Contacts</h2>
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#667672]">Primary Physician</p>
                <p className="text-[16px] font-semibold text-[#1B2422]">{member.primaryDoctor.name}</p>
                <p className="text-sm text-[#485652]">
                  {member.primaryDoctor.specialty} · {member.primaryDoctor.clinic}
                </p>
                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#176B61] pt-1 tabular-nums">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{member.primaryDoctor.phone}</span>
                </p>
              </div>
              <div className="border-t border-[#E3DFD5] pt-3 space-y-1">
                <p className="text-xs font-medium text-[#667672]">Emergency Contact</p>
                <p className="text-[16px] font-semibold text-[#1B2422]">
                  {member.emergencyContact.name} ({member.emergencyContact.relationship})
                </p>
                <p className="inline-flex items-center gap-1.5 text-sm font-medium text-[#176B61] tabular-nums">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{member.emergencyContact.phone}</span>
                </p>
              </div>
            </section>
          </div>
        </div>
      )}

      {subTab === 'timeline' && (
        <section className="rounded-2xl border border-[#E3DFD5] bg-white divide-y divide-[#E3DFD5] shadow-xs">
          {memberTimeline.map((evt) => (
            <div key={evt.id} className="p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-[#667672] tabular-nums">
                  <span>{evt.date}</span>
                  <span aria-hidden="true">·</span>
                  <span>{evt.clinicianOrSource}</span>
                </div>
                <h3 className="text-lg font-semibold text-[#1B2422]">{evt.title}</h3>
                <p className="text-sm text-[#485652]">{evt.summary}</p>
                {evt.sourceDocId && (
                  <button
                    type="button"
                    onClick={() => onViewDocument(evt.sourceDocId!)}
                    className="inline-flex items-center gap-1.5 pt-1 text-sm font-semibold text-[#176B61] hover:underline"
                  >
                    <FileText className="h-4 w-4" aria-hidden="true" />
                    <span>View source: {evt.sourceTitle}</span>
                  </button>
                )}
              </div>
              <StatusLabel state={evt.verificationState} />
            </div>
          ))}
        </section>
      )}

      {subTab === 'medicines' && (
        <section className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 space-y-5 shadow-xs">
          <div>
            <h2 className="text-lg font-semibold text-[#1B2422] mb-3">Active & Pending Medications</h2>
            {activeMeds.length === 0 && pendingMeds.length === 0 ? (
              <p className="text-sm text-[#485652]">No active medications recorded.</p>
            ) : (
              <div className="divide-y divide-[#E3DFD5]">
                {[...pendingMeds, ...activeMeds].map((med) => (
                  <div key={med.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-[16px] font-semibold text-[#1B2422]">
                        {med.name} {med.dose}
                      </p>
                      <p className="text-sm text-[#485652]">
                        {med.frequency} · {med.timingNotes || 'No extra timing note'}
                      </p>
                      {med.changeNote && (
                        <p className="text-xs font-medium text-[#92400E] mt-1">{med.changeNote}</p>
                      )}
                    </div>
                    <StatusLabel state={med.verificationState} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {historicalMeds.length > 0 && (
            <div className="border-t border-[#E3DFD5] pt-4">
              <h3 className="text-md font-semibold text-[#485652] mb-2">Previous / Historical</h3>
              <div className="divide-y divide-[#E3DFD5]">
                {historicalMeds.map((med) => (
                  <div key={med.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#1B2422]">
                        {med.name} {med.dose}
                      </p>
                      <p className="text-xs text-[#667672]">{med.timingNotes}</p>
                    </div>
                    <StatusLabel state="historical" />
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {subTab === 'reports' && (
        <section className="rounded-2xl border border-[#E3DFD5] bg-white divide-y divide-[#E3DFD5] shadow-xs">
          {memberDocs.map((doc) => (
            <div key={doc.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-[#667672] tabular-nums">
                  <span>{doc.date}</span>
                  <span aria-hidden="true">·</span>
                  <span>{doc.doctorOrLab}</span>
                </div>
                <p className="text-[16px] font-semibold text-[#1B2422] mt-0.5">{doc.title}</p>
                <p className="text-sm text-[#485652] mt-0.5">{doc.summary}</p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <StatusLabel state={doc.status} />
                <button
                  type="button"
                  onClick={() => onViewDocument(doc.id)}
                  className="min-h-[40px] rounded-xl border border-[#E3DFD5] px-3.5 py-1.5 text-sm font-medium text-[#1B2422] hover:bg-[#F3F1EC] transition-colors whitespace-nowrap"
                >
                  Open
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {subTab === 'visits' && (
        <section className="rounded-2xl border border-[#E3DFD5] bg-white divide-y divide-[#E3DFD5] shadow-xs">
          {visitEvents.length === 0 ? (
            <p className="p-6 text-sm text-[#485652]">No clinic visits recorded yet.</p>
          ) : (
            visitEvents.map((evt) => (
              <div key={evt.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-[#667672] tabular-nums">
                    {evt.date} · {evt.clinicianOrSource}
                  </p>
                  <p className="text-[16px] font-semibold text-[#1B2422] mt-0.5">{evt.title}</p>
                  <p className="text-sm text-[#485652] mt-0.5">{evt.summary}</p>
                </div>
                <StatusLabel state={evt.verificationState} />
              </div>
            ))
          )}
        </section>
      )}
    </div>
  );
}

import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileCheck2,
  FileText,
  Printer,
  Share2,
  ShieldCheck,
  User,
} from 'lucide-react';
import type {
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
} from '../types/aura';
import { StatusLabel } from '../components/StatusLabel';
import { Badge, Button } from '../components/ui';

interface DoctorBriefViewProps {
  members: FamilyMember[];
  initialMemberId: string;
  medications: Medication[];
  labs: LabMetric[];
  documents: HealthDocument[];
  onBack: () => void;
  onViewSourceDocument: (docId: string) => void;
  onNotify: (msg: string) => void;
}

export function DoctorBriefView({
  members,
  initialMemberId,
  medications,
  labs,
  documents,
  onBack,
  onViewSourceDocument,
  onNotify,
}: DoctorBriefViewProps) {
  const [memberId, setMemberId] = useState(initialMemberId);
  const [questionsText, setQuestionsText] = useState(
    '1. Confirm whether Metformin 500mg should continue alongside the updated Oct 28 cardiology prescription.\n2. Review latest HbA1c (6.8%) and Lipid Panel trends, and establish the next 90-day diagnostic schedule.'
  );
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const member = members.find((m) => m.id === memberId) || members[0];

  // Verified Active Medications
  const verifiedMeds = medications.filter(
    (m) => m.memberId === member.id && m.status === 'active'
  );

  // Pending changes or omission checks
  const pendingChanges = medications.filter(
    (m) =>
      m.memberId === member.id &&
      (m.status === 'needs_confirmation' || Boolean(m.omissionFlag))
  );

  // Labs sorted by date descending
  const memberLabs = labs
    .filter((l) => l.memberId === member.id)
    .sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));

  // Verified documents on file
  const memberDocs = documents
    .filter((d) => d.memberId === member.id && d.status === 'verified')
    .sort((a, b) => b.date.localeCompare(a.date));

  const generateSimulatedShareLink = () => {
    const token = Math.random().toString(36).slice(2, 10);
    const url = `https://aura-health.demo/share/${member.id}/${token}?expires=48h`;
    setShareLink(url);
    setCopied(false);
    onNotify('Simulated 48-hour encrypted clinician link generated.');
  };

  const copyShareLink = async () => {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
    } catch {
      setCopied(true);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Top Action Bar (no-print) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3DFD5] pb-4 no-print">
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          icon={<ArrowLeft className="h-4 w-4" />}
          className="self-start text-[#485652]"
        >
          Back to Profile
        </Button>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Member Switcher */}
          <select
            aria-label="Select family member for Doctor Brief"
            value={member.id}
            onChange={(e) => {
              setMemberId(e.target.value);
              setShareLink(null);
            }}
            className="min-h-[42px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#1B2422] focus:outline-none focus:ring-2 focus:ring-[#176B61]"
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} ({m.familyRoleLabel}) · Blood: {m.bloodGroup}
              </option>
            ))}
          </select>

          {/* 48h Share Link Trigger */}
          <Button
            variant="secondary"
            size="md"
            onClick={generateSimulatedShareLink}
            icon={<Share2 className="h-4 w-4 text-[#176B61]" />}
          >
            Share 48h Link
          </Button>

          {/* Print Trigger */}
          <Button
            variant="primary"
            size="md"
            onClick={() => window.print()}
            icon={<Printer className="h-4 w-4" />}
            className="shadow-xs font-bold"
          >
            Print Brief / PDF
          </Button>
        </div>
      </div>

      {/* Shareable Link Banner (no-print) */}
      {shareLink && (
        <div className="rounded-2xl border border-[#C2DFD9] bg-[#E9F2F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs no-print">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-2">
              <span className="rounded bg-[#176B61] px-2 py-0.5 text-[10px] font-bold text-white uppercase tracking-wider">
                Temporary Token Active
              </span>
              <span className="text-xs font-semibold text-[#0E4841]">
                Read-only verified brief link (Expires in 48 hours)
              </span>
            </div>
            <p className="font-mono text-xs font-medium text-[#1B2422] truncate">{shareLink}</p>
          </div>

          <Button
            variant="primary"
            size="sm"
            onClick={copyShareLink}
            icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            className="shrink-0"
          >
            {copied ? 'Copied' : 'Copy Link'}
          </Button>
        </div>
      )}

      {/* Printable Clinical Summary Article */}
      <article className="rounded-3xl border border-[#E3DFD5] bg-white p-6 sm:p-8 md:p-10 shadow-xs print-container space-y-7">
        {/* Document Header */}
        <header className="border-b-2 border-[#1B2422] pb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded bg-[#E9F2F0] px-2 py-0.5 text-xs font-bold text-[#0E4841]">
                <FileCheck2 className="h-3 w-3 text-[#176B61]" />
                CLINICAL APPOINTMENT BRIEF
              </span>
              <span className="text-xs text-[#667772]">· Verified Family Vault Summary</span>
            </div>
            <h1 className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-3xl font-extrabold tracking-tight text-[#1B2422]">
              {member.fullName}
            </h1>
            <p className="text-xs sm:text-sm text-[#485652] tabular-nums font-medium">
              {member.age} Years Old · Blood Group: <strong className="font-mono font-bold text-[#1B2422]">{member.bloodGroup}</strong> · Last Verified: {member.lastVerifiedAt}
            </p>
          </div>

          <div className="text-left sm:text-right text-xs sm:text-sm text-[#485652] space-y-0.5 pt-2 sm:pt-0 border-t sm:border-t-0 border-[#E3DFD5]">
            <p className="font-bold text-[#1B2422]">Primary Physician:</p>
            <p className="font-semibold text-[#176B61]">{member.primaryDoctor.name}</p>
            <p>{member.primaryDoctor.clinic} · {member.primaryDoctor.phone}</p>
          </div>
        </header>

        {/* Section 1: Relevant Medical History & Allergies */}
        <section className="space-y-3" aria-labelledby="section-allergies">
          <h2 id="section-allergies" className="font-['Plus_Jakarta_Sans'] text-xs font-bold tracking-wider text-[#1B2422] uppercase border-b border-[#E3DFD5] pb-1.5">
            1. Medical History &amp; Drug Allergies
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 rounded-2xl border border-[#E3DFD5] bg-[#F8F7F4] p-4.5">
            {/* Allergies */}
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-[#667772] uppercase tracking-wide">
                Documented Drug Allergies
              </span>
              {member.allergyStatus === 'known' && member.allergies.length > 0 ? (
                member.allergies.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-2.5 text-xs text-[#991B1B]"
                  >
                    <p className="font-bold">
                      {a.allergen} ({a.severity.toUpperCase()})
                    </p>
                    {a.reaction && <p className="font-medium text-[#7F1D1D] mt-0.5">Reaction: {a.reaction}</p>}
                  </div>
                ))
              ) : member.allergyStatus === 'unknown_needs_confirmation' ? (
                <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-2.5 text-xs text-[#92400E] flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" />
                  <span className="font-semibold">Allergy status unknown — confirm with caregiver during consultation</span>
                </div>
              ) : (
                <p className="text-xs font-bold text-[#0E4841] bg-[#E9F2F0] px-2.5 py-1.5 rounded-lg border border-[#C2DFD9] inline-block">
                  ✓ No known drug allergies (Verified across all records)
                </p>
              )}
            </div>

            {/* Diagnosed Chronic Conditions */}
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-[#667772] uppercase tracking-wide">
                Diagnosed Chronic Conditions
              </span>
              {member.conditions.length === 0 ? (
                <p className="text-xs text-[#667772]">No chronic conditions documented.</p>
              ) : (
                <ul className="space-y-1 text-xs text-[#1B2422]">
                  {member.conditions.map((c) => (
                    <li key={c.id} className="flex items-start gap-1.5">
                      <span className="text-[#176B61] font-bold">•</span>
                      <span>
                        <strong className="font-bold">{c.name}</strong>{' '}
                        {c.sinceYear ? <span className="text-[#667772] font-mono">(Diagnosed {c.sinceYear})</span> : ''}
                        {c.notes ? <span className="text-[#667772]"> — {c.notes}</span> : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: Current Verified Medications */}
        <section className="space-y-3" aria-labelledby="section-meds">
          <div className="flex items-center justify-between border-b border-[#E3DFD5] pb-1.5">
            <h2 id="section-meds" className="font-['Plus_Jakarta_Sans'] text-xs font-bold tracking-wider text-[#1B2422] uppercase">
              2. Current Verified Medications ({verifiedMeds.length})
            </h2>
            <span className="text-xs font-semibold text-[#0E4841]">Verified Caregiver List</span>
          </div>

          {verifiedMeds.length === 0 ? (
            <p className="text-xs text-[#667772]">No regular daily medications on file.</p>
          ) : (
            <div className="divide-y divide-[#E3DFD5] rounded-2xl border border-[#E3DFD5] overflow-hidden">
              {verifiedMeds.map((m) => (
                <div
                  key={m.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm bg-white"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <strong className="font-bold text-[#1B2422]">{m.name}</strong>
                      <span className="font-mono text-xs font-bold text-[#176B61] bg-[#E9F2F0] px-2 py-0.5 rounded">
                        {m.dose}
                      </span>
                      {m.brandName && (
                        <span className="text-xs text-[#667772]">({m.brandName})</span>
                      )}
                    </div>
                    <p className="text-xs text-[#485652]">
                      Generic: <strong className="font-semibold text-[#1B2422]">{m.genericName || m.name}</strong>
                      {' · '}{m.frequency} {m.timingNotes ? `(${m.timingNotes})` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
                    <span className="text-[11px] font-mono text-[#667772]">Since {m.startDate}</span>
                    <StatusLabel state={m.verificationState} compact />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Recent Changes & Discrepancies (Prescription Omission Safeguard) */}
        {pendingChanges.length > 0 && (
          <section className="space-y-3" aria-labelledby="section-changes">
            <div className="flex items-center justify-between border-b border-[#FDE68A] pb-1.5">
              <h2 id="section-changes" className="font-['Plus_Jakarta_Sans'] text-xs font-bold tracking-wider text-[#92400E] uppercase flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-[#B45309]" />
                <span>3. Recent Medication Changes &amp; Clarifications Needed</span>
              </h2>
              <span className="text-xs font-bold text-[#92400E]">Prescription Omission Invariant</span>
            </div>

            <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-4.5 space-y-2 text-xs">
              {pendingChanges.map((m) => (
                <div key={m.id} className="flex items-start gap-2 text-[#1B2422]">
                  <span className="text-[#B45309] font-bold mt-0.5">•</span>
                  <div>
                    <strong className="font-bold">{m.name} {m.dose}</strong>: {m.changeNote || m.frequency}
                    {m.omissionFlag && (
                      <span className="block text-[11px] font-semibold text-[#92400E] mt-0.5">
                        Notice: Omitted from Oct 28 specialist prescription. Physician confirmation required before discontinuing chronic therapy.
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Section 4: Recent Diagnostic Labs */}
        <section className="space-y-3" aria-labelledby="section-labs">
          <div className="flex items-center justify-between border-b border-[#E3DFD5] pb-1.5">
            <h2 id="section-labs" className="font-['Plus_Jakarta_Sans'] text-xs font-bold tracking-wider text-[#1B2422] uppercase">
              4. Recent Diagnostic Lab Results
            </h2>
            <span className="text-xs text-[#667772]">Normalized Values</span>
          </div>

          {memberLabs.length === 0 ? (
            <p className="text-xs text-[#667772]">No diagnostic panels recorded on file.</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#E3DFD5]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8F7F4] font-bold text-[#1B2422] border-b border-[#E3DFD5]">
                  <tr>
                    <th className="px-4 py-3">Diagnostic Test</th>
                    <th className="px-4 py-3">Measured Result</th>
                    <th className="px-4 py-3">Reference Range</th>
                    <th className="px-4 py-3">Test Date</th>
                    <th className="px-4 py-3 text-right">Verification</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3DFD5]">
                  {memberLabs.map((l) => (
                    <tr key={l.id} className="hover:bg-[#F8F7F4]/50 transition-colors">
                      <td className="px-4 py-2.5 font-bold text-[#1B2422]">{l.testName}</td>
                      <td className="px-4 py-2.5 font-mono font-bold text-[#1B2422] tabular-nums">
                        {l.value} <span className="font-normal text-[#667772]">{l.unit}</span>
                        {l.flag && l.flag !== 'Normal' && (
                          <span className="ml-1.5 rounded bg-[#FEF3C7] px-1.5 py-0.2 text-[10px] font-bold text-[#92400E] border border-[#FDE68A]">
                            {l.flag}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 font-mono text-[#485652] tabular-nums">{l.referenceRange}</td>
                      <td className="px-4 py-2.5 font-mono text-[#485652] tabular-nums">{l.measuredAt}</td>
                      <td className="px-4 py-2.5 text-right">
                        <StatusLabel state={l.verificationState} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Section 5: Caregiver Questions for the Physician */}
        <section className="space-y-2 no-break" aria-labelledby="section-questions">
          <label htmlFor="brief-questions" className="block text-xs font-bold tracking-wider text-[#1B2422] uppercase border-b border-[#E3DFD5] pb-1.5">
            5. Family Questions for the Attending Physician
          </label>
          <textarea
            id="brief-questions"
            rows={3}
            value={questionsText}
            onChange={(e) => setQuestionsText(e.target.value)}
            className="w-full rounded-2xl border border-[#C9C4B7] bg-[#F8F7F4] p-3.5 text-xs text-[#1B2422] font-medium leading-relaxed focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B61]"
          />
        </section>

        {/* Section 6: Source Documents Audit Trail */}
        <section className="space-y-2 border-t border-[#E3DFD5] pt-4" aria-labelledby="section-sources">
          <h2 id="section-sources" className="text-xs font-bold tracking-wider text-[#667772] uppercase">
            6. Source Records on File ({memberDocs.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {memberDocs.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onViewSourceDocument(d.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E3DFD5] bg-[#F8F7F4] px-3 py-1.5 text-xs font-semibold text-[#1B2422] hover:border-[#176B61] hover:bg-[#E9F2F0] hover:text-[#0E4841] transition-colors"
              >
                <FileText className="h-3.5 w-3.5 text-[#176B61]" aria-hidden="true" />
                <span>{d.title} ({d.date})</span>
              </button>
            ))}
          </div>
        </section>

        {/* Document Footer Disclaimer */}
        <footer className="border-t border-[#E3DFD5] pt-4 text-[11px] text-[#667772] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>
            AURA Health Family Records Platform · Generated for clinical consultation only.
          </span>
          <span className="font-mono">
            Document ID: aura-brief-{member.id}-{member.lastVerifiedAt}
          </span>
        </footer>
      </article>
    </div>
  );
}

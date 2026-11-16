import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Copy,
  FileText,
  Printer,
  Share2,
} from 'lucide-react';
import type {
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
} from '../types/aura';
import { StatusLabel } from '../components/StatusLabel';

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
    '1. Confirm whether Metformin 500mg should continue alongside the updated cardiology prescription.\n2. Review latest HbA1c / TSH trends and next lab schedule.'
  );
  const [shareLink, setShareLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const member = members.find((m) => m.id === memberId) || members[0];
  const verifiedMeds = medications.filter(
    (m) => m.memberId === member.id && m.status === 'active'
  );
  const pendingChanges = medications.filter(
    (m) =>
      m.memberId === member.id &&
      (m.status === 'needs_confirmation' || Boolean(m.omissionFlag))
  );
  const memberLabs = labs
    .filter((l) => l.memberId === member.id)
    .sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));
  const memberDocs = documents
    .filter((d) => d.memberId === member.id && d.status === 'verified')
    .sort((a, b) => b.date.localeCompare(a.date));

  const generateSimulatedShareLink = () => {
    const token = Math.random().toString(36).slice(2, 10);
    const url = `https://aura-health.demo/share/${member.id}/${token}?expires=48h`;
    setShareLink(url);
    setCopied(false);
    onNotify('Simulated 48-hour read-only Doctor Brief link generated.');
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-medium text-[#52605C] hover:text-[#1E2725]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back</span>
        </button>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Select family member for Doctor Brief"
            value={member.id}
            onChange={(e) => {
              setMemberId(e.target.value);
              setShareLink(null);
            }}
            className="min-h-[42px] rounded-xl border border-[#C9C6BC] bg-white px-3 text-sm font-medium text-[#1E2725]"
          >
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} ({m.familyRoleLabel})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={generateSimulatedShareLink}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-[#E2E0D8] bg-white px-3.5 py-2 text-sm font-semibold text-[#1E2725] hover:bg-[#F0EFEA] whitespace-nowrap"
          >
            <Share2 className="h-4 w-4 text-[#176B61]" aria-hidden="true" />
            <span>Share 48h Link</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#176B61] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12564E] whitespace-nowrap"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>Print Brief</span>
          </button>
        </div>
      </div>

      {shareLink && (
        <div className="rounded-xl border border-[#176B61]/40 bg-[#E8F2F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F4B44]">
              Simulated Expiring Share Link (Demo Only · Read-only confirmed summary)
            </p>
            <p className="font-mono text-xs text-[#1E2725] truncate mt-0.5">{shareLink}</p>
          </div>
          <button
            type="button"
            onClick={copyShareLink}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#176B61] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#12564E] whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            <span>{copied ? 'Copied' : 'Copy Link'}</span>
          </button>
        </div>
      )}

      {/* Printable 1-Page Doctor Summary */}
      <article className="rounded-2xl border border-[#E2E0D8] bg-white p-6 sm:p-8 space-y-6 print-container">
        <header className="border-b border-[#E2E0D8] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#176B61]">
              AURA HEALTH · APPOINTMENT BRIEF (SYNTHETIC DEMO DATA)
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#1E2725] mt-1">
              {member.fullName}
            </h1>
            <p className="text-sm text-[#52605C] mt-1 tabular-nums">
              {member.age} yrs · Blood Group {member.bloodGroup} · Last verified {member.lastVerifiedAt}
            </p>
          </div>
          <div className="text-sm text-[#52605C] sm:text-right">
            <p className="font-semibold text-[#1E2725]">{member.primaryDoctor.name}</p>
            <p>{member.primaryDoctor.clinic}</p>
          </div>
        </header>

        {/* Section 1: Relevant History & Allergies */}
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#52605C]">1. RELEVANT HISTORY &amp; ALLERGIES</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-[#E2E0D8] bg-[#F7F7F4] p-4">
            <div>
              <p className="text-xs font-semibold text-[#6D7A76] mb-1">Allergies</p>
              {member.allergyStatus === 'known' && member.allergies.length > 0 ? (
                member.allergies.map((a) => (
                  <p key={a.id} className="text-sm font-semibold text-[#991B1B]">
                    {a.allergen} ({a.severity}) — {a.reaction}
                  </p>
                ))
              ) : member.allergyStatus === 'unknown_needs_confirmation' ? (
                <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#92400E]">
                  <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Unknown — clarify with patient during visit</span>
                </p>
              ) : (
                <p className="text-sm text-[#1E2725]">No known drug allergies (Verified)</p>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-[#6D7A76] mb-1">Confirmed Conditions</p>
              {member.conditions.length === 0 ? (
                <p className="text-sm text-[#1E2725]">None documented</p>
              ) : (
                <ul className="text-sm text-[#1E2725] space-y-0.5">
                  {member.conditions.map((c) => (
                    <li key={c.id}>
                      • <strong>{c.name}</strong> {c.sinceYear ? `(since ${c.sinceYear})` : ''}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* Section 2: Current Confirmed Medicines */}
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#52605C]">2. CURRENT VERIFIED MEDICINES</h2>
          {verifiedMeds.length === 0 ? (
            <p className="text-sm text-[#52605C]">No regular medications on file.</p>
          ) : (
            <div className="divide-y divide-[#E2E0D8] rounded-xl border border-[#E2E0D8]">
              {verifiedMeds.map((m) => (
                <div key={m.id} className="px-4 py-2.5 flex items-center justify-between gap-4 text-sm">
                  <div>
                    <strong className="text-[#1E2725]">{m.name} {m.dose}</strong>
                    <span className="text-[#52605C]"> — {m.frequency}</span>
                  </div>
                  <StatusLabel state={m.verificationState} compact />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Section 3: Recent Changes & Discrepancies */}
        {pendingChanges.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-bold text-[#52605C]">3. RECENT CHANGES &amp; CLARIFICATIONS NEEDED</h2>
            <div className="rounded-xl border border-[#F59E0B] bg-[#FFFBEB] p-4 space-y-1.5 text-sm">
              {pendingChanges.map((m) => (
                <p key={m.id} className="text-[#1E2725]">
                  • <strong>{m.name} {m.dose}:</strong> {m.changeNote || m.frequency}
                </p>
              ))}
            </div>
          </section>
        )}

        {/* Section 4: Recent Labs */}
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-[#52605C]">4. RECENT LAB RESULTS</h2>
          {memberLabs.length === 0 ? (
            <p className="text-sm text-[#52605C]">No lab results recorded.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#E2E0D8]">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F7F7F4] text-xs font-semibold text-[#52605C]">
                  <tr>
                    <th className="px-4 py-2.5">Test</th>
                    <th className="px-4 py-2.5">Result</th>
                    <th className="px-4 py-2.5">Reference</th>
                    <th className="px-4 py-2.5">Date</th>
                    <th className="px-4 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8]">
                  {memberLabs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-medium text-[#1E2725]">{l.testName}</td>
                      <td className="px-4 py-2.5 font-mono font-semibold text-[#1E2725] tabular-nums">
                        {l.value} {l.unit}
                      </td>
                      <td className="px-4 py-2.5 text-[#52605C] tabular-nums">{l.referenceRange}</td>
                      <td className="px-4 py-2.5 text-[#52605C] tabular-nums">{l.measuredAt}</td>
                      <td className="px-4 py-2.5">
                        <StatusLabel state={l.verificationState} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Section 5: Caregiver Questions */}
        <section className="space-y-2">
          <label htmlFor="brief-questions" className="block text-sm font-bold text-[#52605C]">
            5. FAMILY QUESTIONS FOR THE DOCTOR
          </label>
          <textarea
            id="brief-questions"
            rows={3}
            value={questionsText}
            onChange={(e) => setQuestionsText(e.target.value)}
            className="w-full rounded-xl border border-[#C9C6BC] bg-[#F7F7F4] p-3 text-sm text-[#1E2725]"
          />
        </section>

        {/* Section 6: Source Documents */}
        <section className="space-y-2 border-t border-[#E2E0D8] pt-4">
          <h2 className="text-sm font-bold text-[#52605C]">6. SOURCE DOCUMENTS ON FILE</h2>
          <div className="flex flex-wrap gap-2">
            {memberDocs.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onViewSourceDocument(d.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E0D8] bg-[#F7F7F4] px-3 py-1.5 text-xs font-medium text-[#1E2725] hover:border-[#176B61]"
              >
                <FileText className="h-3.5 w-3.5 text-[#176B61]" aria-hidden="true" />
                <span>{d.title} ({d.date})</span>
              </button>
            ))}
          </div>
        </section>
      </article>
    </div>
  );
}

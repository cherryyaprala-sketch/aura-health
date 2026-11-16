import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  FileText,
  Loader2,
  Phone,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  AskResponse,
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
  TimelineEvent,
} from '../types/aura';
import { EditorialIllustration, StatusLabel } from '../components/StatusLabel';

interface AskAuraViewProps {
  members: FamilyMember[];
  medications: Medication[];
  documents: HealthDocument[];
  labs: LabMetric[];
  timeline: TimelineEvent[];
  initialQuestion?: string | null;
  preferredMemberId?: string;
  onViewSourceDocument: (docId: string) => void;
  onOpenEmergency: () => void;
  onOpenDoctorBrief: (memberId: string) => void;
}

const SUGGESTED_QUESTIONS = [
  'What medicines does Dad take?',
  'What changed recently?',
  "When was Mom's last blood test?",
  "Prepare Dad's doctor summary.",
];

export function AskAuraView({
  members,
  medications,
  documents,
  labs,
  timeline,
  initialQuestion,
  preferredMemberId,
  onViewSourceDocument,
  onOpenEmergency,
  onOpenDoctorBrief,
}: AskAuraViewProps) {
  const [query, setQuery] = useState(initialQuestion || '');
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>(preferredMemberId || '');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<AskResponse | null>(null);

  const runQuery = async (text: string) => {
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setErrorMsg('Please enter a question about your family health records.');
      return;
    }

    setErrorMsg(null);
    setIsLoading(true);
    try {
      const res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed,
          preferredMemberId: selectedMemberFilter || undefined,
          context: {
            members,
            medications,
            documents,
            labs,
            timeline,
          },
        }),
      });

      if (!res.ok) {
        throw new Error('Could not complete search.');
      }

      const data = (await res.json()) as AskResponse;
      setResult(data);
    } catch {
      setErrorMsg('Unable to search records right now. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (initialQuestion && initialQuestion.trim().length > 1) {
      setQuery(initialQuestion);
      void runQuery(initialQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuestion]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runQuery(query);
  };

  return (
    <div className="space-y-6">
      {/* Header + Search Box */}
      <section className="rounded-2xl border border-[#E2E0D8] bg-white overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-5 sm:p-7 space-y-5">
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#1E2725]">Ask AURA</h1>
              <p className="mt-1 text-[16px] text-[#52605C]">
                Search your family&apos;s uploaded records with source citations. AURA organizes facts — it is not a doctor and never prescribes.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <label htmlFor="ask-aura-input" className="sr-only">
                    Ask a question about family records
                  </label>
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-[#6D7A76]"
                    aria-hidden="true"
                  />
                  <input
                    id="ask-aura-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ask about medicines, lab reports, allergies, or recent changes..."
                    className="w-full min-h-[48px] rounded-xl border border-[#C9C6BC] bg-[#F7F7F4] pl-11 pr-4 text-[16px] text-[#1E2725] focus:bg-white focus:border-[#176B61]"
                  />
                </div>

                <select
                  aria-label="Filter by family member"
                  value={selectedMemberFilter}
                  onChange={(e) => setSelectedMemberFilter(e.target.value)}
                  className="min-h-[48px] rounded-xl border border-[#C9C6BC] bg-white px-3 text-sm font-medium text-[#1E2725]"
                >
                  <option value="">Auto-detect member</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.familyRoleLabel} ({m.fullName.split(' ')[0]})
                    </option>
                  ))}
                </select>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#176B61] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#12564E] disabled:opacity-70 whitespace-nowrap"
                >
                  {isLoading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Checking...</span>
                    </>
                  ) : (
                    <span>Find Evidence</span>
                  )}
                </button>
              </div>

              {errorMsg && (
                <p role="alert" className="text-sm font-medium text-[#991B1B]">
                  {errorMsg}
                </p>
              )}
            </form>

            {/* Suggested Queries */}
            <div>
              <p className="text-xs font-semibold text-[#6D7A76] mb-2">Suggested questions</p>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setQuery(q);
                      void runQuery(q);
                    }}
                    className="min-h-[38px] rounded-lg border border-[#E2E0D8] bg-[#F7F7F4] px-3 py-1.5 text-sm font-medium text-[#1E2725] hover:border-[#176B61] hover:bg-[#E8F2F0] hover:text-[#0F4B44] whitespace-nowrap"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#E2E0D8] bg-[#F7F7F4] min-h-[180px]">
            <EditorialIllustration
              src="/src/assets/images/aura_ask_evidence_1794814719563.jpg"
              alt="Minimalist medical notebook with indexed tabs and reading glasses"
              className="lg:h-full"
            />
          </div>
        </div>
      </section>

      {/* Emergency Escalation UI */}
      {result?.emergencyEscalation && (
        <section
          role="alert"
          className="rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="h-7 w-7 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <h2 className="text-xl font-bold text-[#991B1B]">
                {result.emergencyEscalation.headline}
              </h2>
              <p className="mt-1 text-[16px] font-medium text-[#7F1D1D]">{result.answer}</p>
            </div>
          </div>

          <ul className="space-y-1.5 text-[15px] text-[#7F1D1D] pl-10">
            {result.emergencyEscalation.instructions.map((step, i) => (
              <li key={i}>• {step}</li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center gap-3 pl-0 sm:pl-10 pt-1">
            <a
              href="tel:112"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#B91C1C] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#991B1B]"
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              <span>Call {result.emergencyEscalation.helpline} Now</span>
            </a>
            <button
              type="button"
              onClick={onOpenEmergency}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#B91C1C] bg-white px-4 py-2.5 text-sm font-bold text-[#991B1B] hover:bg-red-50"
            >
              Open Emergency Profile
            </button>
          </div>
        </section>
      )}

      {/* Medication Decision Refusal Banner */}
      {result?.safetyRefusal && (
        <section
          role="status"
          className="rounded-2xl border border-[#F59E0B] bg-[#FFFBEB] p-5 sm:p-6 space-y-2"
        >
          <div className="flex items-center gap-2 text-[#92400E]">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold">{result.safetyRefusal.reason}</h2>
          </div>
          <p className="text-[16px] text-[#1E2725]">{result.answer}</p>
          <p className="text-sm font-medium text-[#92400E]">{result.safetyRefusal.guidance}</p>
        </section>
      )}

      {/* Evidence Grounded Answer & Source Cards */}
      {result && !result.emergencyEscalation && (
        <section className="space-y-4" aria-live="polite">
          {!result.safetyRefusal && (
            <div className="rounded-2xl border border-[#E2E0D8] bg-white p-5 sm:p-6 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6D7A76]">
                <span className="font-semibold text-[#176B61]">Evidence Summary</span>
                <span>Analyzed via {result.modelUsed}</span>
              </div>
              <p className="text-[17px] leading-relaxed text-[#1E2725]">{result.answer}</p>

              {result.question.toLowerCase().includes('summary') && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => onOpenDoctorBrief(selectedMemberFilter || members[0].id)}
                    className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-[#176B61] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12564E]"
                  >
                    Open Printable Doctor Brief
                  </button>
                </div>
              )}
            </div>
          )}

          {result.claims.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-[#52605C]">
                Source Evidence Cards ({result.claims.length})
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {result.claims.map((claim, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E0D8] bg-white p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <StatusLabel state={claim.verificationState} />
                        <span className="text-xs text-[#6D7A76] tabular-nums">{claim.sourceDate}</span>
                      </div>
                      <p className="text-[15px] font-medium text-[#1E2725]">{claim.statement}</p>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#E2E0D8] pt-2.5 text-xs">
                      <span className="text-[#52605C] truncate pr-2">{claim.sourceTitle}</span>
                      <button
                        type="button"
                        onClick={() => onViewSourceDocument(claim.sourceDocId)}
                        className="inline-flex items-center gap-1 font-semibold text-[#176B61] hover:underline whitespace-nowrap shrink-0"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View source</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.limitations.length > 0 && (
            <div className="rounded-xl border border-[#E2E0D8] bg-[#F0EFEA] px-4 py-3 text-sm text-[#52605C]">
              {result.limitations.map((lim, i) => (
                <p key={i}>{lim}</p>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

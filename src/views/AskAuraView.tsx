import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Loader2,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  X,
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
import { Badge, Button, Card } from '../components/ui';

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
        throw new Error('Search request failed.');
      }

      const data = (await res.json()) as AskResponse;
      setResult(data);
    } catch {
      setErrorMsg('Unable to search records right now. Please check network and try again.');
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
    <div className="space-y-6 sm:space-y-8">
      {/* Search Hero Box */}
      <section className="rounded-2xl border border-[#E3DFD5] bg-white overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-8 p-5 sm:p-7 space-y-5">
            <div>
              <div className="flex items-center gap-2 mb-1.5">
                <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-[#E9F2F0] px-2 text-xs font-semibold text-[#0E4841]">
                  <Sparkles className="h-3.5 w-3.5 text-[#176B61]" aria-hidden="true" />
                  Evidence-Grounded Query
                </span>
                <span className="text-xs text-[#667772]">· Zero Hallucination Guardrail</span>
              </div>
              <h1 className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-3xl font-bold tracking-tight text-[#1B2422]">
                Ask AURA
              </h1>
              <p className="mt-1 text-sm sm:text-base text-[#485652] leading-relaxed">
                Query your family&apos;s uploaded clinical documents with verifiable source citations. AURA organizes grounded facts — it never invents medical data, diagnoses conditions, or changes prescriptions.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                {/* Search Input */}
                <div className="relative flex-1">
                  <label htmlFor="ask-aura-input" className="sr-only">
                    Ask a question about family records
                  </label>
                  <Search
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4.5 w-4.5 text-[#667772]"
                    aria-hidden="true"
                  />
                  <input
                    id="ask-aura-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Ask about active medicines, lab trends, doctor visits, or allergies..."
                    className="w-full min-h-[48px] rounded-xl border border-[#C9C4B7] bg-[#F8F7F4] pl-11 pr-4 text-sm sm:text-base text-[#1B2422] placeholder:text-[#667772]/70 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B61] transition-colors"
                  />
                </div>

                {/* Member selector */}
                <select
                  aria-label="Filter search to family member"
                  value={selectedMemberFilter}
                  onChange={(e) => setSelectedMemberFilter(e.target.value)}
                  className="min-h-[48px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 text-xs sm:text-sm font-semibold text-[#1B2422] focus:outline-none focus:ring-2 focus:ring-[#176B61]"
                >
                  <option value="">Auto-detect member</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.familyRoleLabel} · {m.fullName.split(' ')[0]}
                    </option>
                  ))}
                </select>

                {/* Submit button */}
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={isLoading}
                  loading={isLoading}
                  icon={<Search className="h-4 w-4" />}
                  className="shrink-0"
                >
                  {isLoading ? 'Checking Records...' : 'Find Evidence'}
                </Button>
              </div>

              {errorMsg && (
                <div role="alert" className="flex items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs font-semibold text-[#991B1B]">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>

            {/* Suggested Prompt Chips */}
            <div className="pt-1">
              <span className="block text-xs font-semibold text-[#667772] mb-2 uppercase tracking-wider">
                Suggested clinical queries:
              </span>
              <div className="flex flex-wrap gap-2">
                {SUGGESTED_QUESTIONS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      setQuery(q);
                      void runQuery(q);
                    }}
                    className="min-h-[36px] rounded-xl border border-[#E3DFD5] bg-[#F8F7F4] px-3.5 py-1.5 text-xs font-semibold text-[#1B2422] hover:border-[#176B61] hover:bg-[#E9F2F0] hover:text-[#0E4841] transition-all select-none"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-[#E3DFD5] bg-[#F8F7F4] min-h-[160px] lg:min-h-0 flex items-center justify-center">
            <EditorialIllustration
              src="/src/assets/images/aura_ask_evidence_1794814719563.jpg"
              alt="Minimalist medical notebook with indexed tabs and reading glasses"
              className="lg:h-full max-h-[220px]"
            />
          </div>
        </div>
      </section>

      {/* Emergency Escalation Alert UI (Red-Flag Symptoms) */}
      {result?.emergencyEscalation && (
        <section
          role="alert"
          aria-live="assertive"
          className="rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] p-5 sm:p-7 shadow-md space-y-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#B91C1C] text-white shadow-xs">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 rounded bg-white px-2.5 py-0.5 text-xs font-bold text-[#991B1B] border border-[#FCA5A5] mb-1">
                Immediate Clinical Red-Flag Detected
              </div>
              <h2 className="font-['Plus_Jakarta_Sans'] text-xl sm:text-2xl font-bold tracking-tight text-[#991B1B]">
                {result.emergencyEscalation.headline}
              </h2>
              <p className="mt-1 text-sm sm:text-base font-semibold text-[#7F1D1D] leading-relaxed">
                {result.answer}
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#FCA5A5] bg-white/80 p-4 space-y-2">
            <span className="block text-xs font-bold text-[#991B1B] uppercase tracking-wider">
              Emergency Instructions:
            </span>
            <ul className="space-y-1.5 text-xs sm:text-sm text-[#7F1D1D]">
              {result.emergencyEscalation.instructions.map((step, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="font-bold">•</span>
                  <span>{step}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Explicit User Calling Interaction */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <a
              href="tel:112"
              className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-[#B91C1C] px-6 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-[#991B1B] transition-colors focus:ring-2 focus:ring-offset-2 focus:ring-[#B91C1C]"
              aria-label={`Call emergency services at ${result.emergencyEscalation.helpline}`}
            >
              <Phone className="h-4.5 w-4.5" aria-hidden="true" />
              <span>Call Emergency ({result.emergencyEscalation.helpline})</span>
            </a>

            <Button
              variant="outline"
              size="lg"
              onClick={onOpenEmergency}
              icon={<ShieldAlert className="h-4.5 w-4.5 text-[#B91C1C]" />}
              className="border-[#B91C1C] text-[#991B1B] hover:bg-[#FEF2F2]"
            >
              Open Family Emergency Profile
            </Button>
          </div>
        </section>
      )}

      {/* Medication Decision / Refusal Guardrail Banner */}
      {result?.safetyRefusal && (
        <section
          role="status"
          className="rounded-2xl border-2 border-[#FDE68A] bg-[#FFFBEB] p-5 sm:p-6 shadow-xs space-y-3"
        >
          <div className="flex items-center gap-2.5 text-[#92400E]">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEF3C7] border border-[#FDE68A]">
              <AlertTriangle className="h-4.5 w-4.5 text-[#B45309]" aria-hidden="true" />
            </div>
            <h2 className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg font-bold">
              {result.safetyRefusal.reason}
            </h2>
          </div>
          <p className="text-sm sm:text-base text-[#1B2422] leading-relaxed">
            {result.answer}
          </p>
          <div className="rounded-xl border border-[#FDE68A] bg-white p-3.5 text-xs text-[#92400E] font-medium leading-relaxed">
            <strong>Clinical Safety Guidance:</strong> {result.safetyRefusal.guidance}
          </div>
        </section>
      )}

      {/* Evidence-Grounded Answer & Claims */}
      {result && !result.emergencyEscalation && (
        <section className="space-y-6" aria-live="polite">
          {!result.safetyRefusal && (
            <div className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-7 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3DFD5] pb-3 text-xs text-[#667772]">
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-[#176B61]" />
                  <span className="font-bold text-[#176B61]">Evidence Summary</span>
                </div>
                <span className="font-mono">Retrieved via {result.modelUsed}</span>
              </div>

              <p className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg leading-relaxed text-[#1B2422]">
                {result.answer}
              </p>

              {/* If summary question, provide direct button to Doctor Brief */}
              {result.question.toLowerCase().includes('summary') && (
                <div className="pt-2 border-t border-[#E3DFD5]">
                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => onOpenDoctorBrief(selectedMemberFilter || members[0].id)}
                    icon={<FileText className="h-4 w-4" />}
                  >
                    Open Printable Doctor Brief
                  </Button>
                </div>
              )}
            </div>
          )}

          {/* Evidence Claim Cards */}
          {result.claims.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-['Plus_Jakarta_Sans'] text-sm sm:text-base font-bold text-[#1B2422]">
                  Supporting Source Documents ({result.claims.length})
                </h3>
                <span className="text-xs text-[#667772]">All claims tied to vault records</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {result.claims.map((claim, idx) => (
                  <div
                    key={idx}
                    className="flex flex-col justify-between gap-3.5 rounded-2xl border border-[#E3DFD5] bg-white p-4.5 sm:p-5 shadow-xs transition-all hover:border-[#176B61]"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <StatusLabel state={claim.verificationState} />
                        <span className="text-xs font-mono text-[#667772]">{claim.sourceDate}</span>
                      </div>
                      <p className="text-sm font-semibold text-[#1B2422] leading-relaxed">
                        {claim.statement}
                      </p>
                    </div>

                    <div className="flex items-center justify-between border-t border-[#E3DFD5] pt-3 text-xs">
                      <span className="text-[#485652] font-medium truncate pr-2 max-w-[220px]">
                        {claim.sourceTitle}
                      </span>
                      <button
                        type="button"
                        onClick={() => onViewSourceDocument(claim.sourceDocId)}
                        className="inline-flex items-center gap-1 font-bold text-[#176B61] hover:underline whitespace-nowrap shrink-0"
                      >
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>View Source</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Limitations Disclosure */}
          {result.limitations.length > 0 && (
            <div className="rounded-xl border border-[#E3DFD5] bg-[#F8F7F4] p-4 text-xs text-[#485652] space-y-1">
              <span className="font-semibold text-[#1B2422] block mb-0.5">Verification Boundaries:</span>
              {result.limitations.map((lim, i) => (
                <p key={i}>• {lim}</p>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

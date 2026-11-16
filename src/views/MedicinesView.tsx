import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, Clock, FileText } from 'lucide-react';
import type { FamilyMember, Medication } from '../types/aura';
import { identityOutcomeLabel, reconcilePrescriptions } from '../lib/clinicalSafety';
import { StatusLabel } from '../components/StatusLabel';

interface MedicinesViewProps {
  members: FamilyMember[];
  medications: Medication[];
  onConfirmMedication: (medId: string) => void;
  onMarkHistorical: (medId: string) => void;
  onViewSourceDocument: (docId: string) => void;
}

export function MedicinesView({
  members,
  medications,
  onConfirmMedication,
  onMarkHistorical,
  onViewSourceDocument,
}: MedicinesViewProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string>(members[0]?.id || 'mem-ramesh');

  const selectedMember = members.find((m) => m.id === selectedMemberId) || members[0];
  const memberMeds = medications.filter((m) => m.memberId === selectedMember.id);

  const pendingMeds = memberMeds.filter((m) => m.status === 'needs_confirmation');
  const activeMeds = memberMeds.filter((m) => m.status === 'active');
  const historicalMeds = memberMeds.filter((m) => m.status === 'historical');

  // Prescription Comparison Example for Ramesh Rao (July GP Rx vs Oct Cardiology Rx)
  const showCardioComparison = selectedMember.id === 'mem-ramesh';
  const comparison = showCardioComparison
    ? reconcilePrescriptions(
        [
          { name: 'Metformin', dose: '500mg', frequency: 'Twice daily' },
          { name: 'Telmisartan', dose: '20mg', frequency: 'Once daily' },
          { name: 'Glimepiride', dose: '1mg', frequency: 'Once daily' },
          { name: 'Aspirin (Ecosprin)', dose: '75mg', frequency: 'Once daily' },
        ],
        [
          { name: 'Telmisartan', dose: '40mg', frequency: 'Once daily morning' },
          { name: 'Atorvastatin', dose: '10mg', frequency: 'Once daily at bedtime' },
          { name: 'Aspirin (Ecosprin)', dose: '75mg', frequency: 'Once daily after lunch' },
        ]
      )
    : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-[#1E2725]">Medicines & Changes</h1>
        <p className="mt-1 text-[16px] text-[#52605C]">
          Clear separation between verified active medicines, unconfirmed prescription changes, and historical regimens.
        </p>
      </div>

      {/* Member Switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {members.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => setSelectedMemberId(m.id)}
            className={`min-h-[42px] rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
              selectedMember.id === m.id
                ? 'bg-[#176B61] text-white'
                : 'border border-[#E2E0D8] bg-white text-[#52605C] hover:text-[#1E2725]'
            }`}
          >
            {m.familyRoleLabel} · {m.fullName.split(' ')[0]}
          </button>
        ))}
      </div>

      {/* Prescription Comparison & Omission Safety Panel */}
      {comparison && (
        <section
          aria-labelledby="comparison-heading"
          className="rounded-2xl border border-[#E2E0D8] bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 id="comparison-heading" className="text-lg font-semibold text-[#1E2725]">
                Prescription Comparison: July GP Note vs. Oct 28 Cardiology Note
              </h2>
              <p className="text-sm text-[#52605C]">
                Side-by-side medication change check so chronic medicines are never accidentally dropped.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onViewSourceDocument('doc-ramesh-oct-cardio')}
              className="inline-flex min-h-[38px] items-center gap-1.5 text-sm font-semibold text-[#176B61] hover:underline whitespace-nowrap shrink-0"
            >
              <FileText className="h-4 w-4" aria-hidden="true" />
              <span>View Oct 28 Rx</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {comparison.doseChanged.map((item) => (
              <div key={item.name} className="rounded-xl border border-[#F59E0B]/60 bg-[#FFFBEB] p-4 space-y-1.5">
                <span className="text-xs font-semibold text-[#92400E]">Dose Adjustment Detected</span>
                <p className="text-[16px] font-semibold text-[#1E2725]">{item.name}</p>
                <div className="flex items-center gap-2 text-sm text-[#52605C] tabular-nums">
                  <span className="line-through">{item.previousDose}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-[#92400E]" aria-hidden="true" />
                  <strong className="text-[#1E2725]">{item.latestDose}</strong>
                </div>
                <p className="text-xs text-[#52605C]">{item.frequency}</p>
              </div>
            ))}

            {comparison.added.map((item) => (
              <div key={item.name} className="rounded-xl border border-[#F59E0B]/60 bg-[#FFFBEB] p-4 space-y-1.5">
                <span className="text-xs font-semibold text-[#92400E]">Newly Added Medicine</span>
                <p className="text-[16px] font-semibold text-[#1E2725]">
                  {item.name} {item.dose}
                </p>
                <p className="text-xs text-[#52605C]">{item.frequency}</p>
              </div>
            ))}

            {comparison.notListedInLatest.map((item) => (
              <div key={item.name} className="rounded-xl border border-[#E2E0D8] bg-[#F7F7F4] p-4 space-y-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#92400E]">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Omission Safety Check</span>
                </span>
                <p className="text-[16px] font-semibold text-[#1E2725]">
                  {item.name} {item.dose}
                </p>
                <p className="text-xs text-[#52605C] leading-relaxed">{item.statusMessage}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Needs Confirmation Section */}
      {pendingMeds.length > 0 && (
        <section className="rounded-2xl border border-[#F59E0B] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-[#B45309]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[#1E2725]">
              Needs Confirmation ({pendingMeds.length})
            </h2>
          </div>
          <p className="text-sm text-[#52605C]">
            These items were extracted from a recent prescription and are excluded from Emergency Mode until a caregiver confirms them.
          </p>

          <div className="divide-y divide-[#E2E0D8]">
            {pendingMeds.map((med) => (
              <div key={med.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold text-[#1E2725]">
                      {med.name} {med.dose}
                    </span>
                    {med.brandName && (
                      <span className="text-sm font-medium text-[#52605C]">
                        ({med.brandName})
                      </span>
                    )}
                    <StatusLabel state="needs_confirmation" />
                  </div>
                  <p className="text-sm text-[#52605C]">
                    Active ingredient: <strong className="font-medium text-[#1E2725]">{med.genericName || med.name}</strong>
                    {med.formPackaging ? ` · ${med.formPackaging}` : ''}
                  </p>
                  <p className="text-sm text-[#52605C]">
                    {med.frequency} · {med.timingNotes}
                  </p>
                  {med.referenceSource && (
                    <p className="text-xs text-[#6D7A76]">
                      Reference check: {identityOutcomeLabel(med.identityOutcome)}
                      {med.referenceSource !== 'Unlinked' ? ` · ${med.referenceSource}` : ''}
                    </p>
                  )}
                  {med.changeNote && (
                    <p className="text-xs font-medium text-[#92400E]">{med.changeNote}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {med.sourceDocId && (
                    <button
                      type="button"
                      onClick={() => onViewSourceDocument(med.sourceDocId!)}
                      className="min-h-[40px] rounded-xl border border-[#E2E0D8] px-3 py-1.5 text-sm font-medium text-[#1E2725] hover:bg-[#F0EFEA]"
                    >
                      Source
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onConfirmMedication(med.id)}
                    className="min-h-[40px] rounded-xl bg-[#176B61] px-4 py-1.5 text-sm font-semibold text-white hover:bg-[#12564E] whitespace-nowrap"
                  >
                    Confirm as Active
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Verified Active Medications */}
      <section className="rounded-2xl border border-[#E2E0D8] bg-white p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-5 w-5 text-[#176B61]" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[#1E2725]">
            Active Verified Medicines ({activeMeds.length})
          </h2>
        </div>

        {activeMeds.length === 0 ? (
          <p className="text-sm text-[#52605C]">No active daily medicines recorded for {selectedMember.fullName}.</p>
        ) : (
          <div className="divide-y divide-[#E2E0D8]">
            {activeMeds.map((med) => (
              <div key={med.id} className="py-4 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-semibold text-[#1E2725]">
                      {med.name} {med.dose}
                    </span>
                    {med.brandName && (
                      <span className="text-sm font-medium text-[#52605C]">
                        ({med.brandName})
                      </span>
                    )}
                    <StatusLabel state={med.verificationState} />
                  </div>
                  <p className="text-sm text-[#52605C]">
                    Active ingredient: <strong className="font-medium text-[#1E2725]">{med.genericName || med.name}</strong>
                    {med.formPackaging ? ` · ${med.formPackaging}` : ''}
                  </p>
                  <p className="text-sm text-[#52605C]">
                    {med.frequency}
                    {med.timingNotes ? ` · ${med.timingNotes}` : ''}
                  </p>
                  <p className="text-xs text-[#6D7A76] tabular-nums">
                    Since {med.startDate} · {med.prescribedBy || 'Recorded physician'}
                    {med.referenceSource && med.referenceSource !== 'Unlinked'
                      ? ` · ${identityOutcomeLabel(med.identityOutcome)} (${med.referenceSource})`
                      : ''}
                  </p>
                  {med.omissionFlag && med.changeNote && (
                    <p className="inline-flex items-center gap-1.5 rounded-md bg-[#FEF3C7] px-2.5 py-1 text-xs font-medium text-[#92400E] mt-1">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{med.changeNote}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {med.sourceDocId && (
                    <button
                      type="button"
                      onClick={() => onViewSourceDocument(med.sourceDocId!)}
                      className="min-h-[40px] rounded-xl border border-[#E2E0D8] px-3 py-1.5 text-sm font-medium text-[#1E2725] hover:bg-[#F0EFEA]"
                    >
                      Source
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onMarkHistorical(med.id)}
                    className="min-h-[40px] rounded-xl border border-[#E2E0D8] px-3 py-1.5 text-sm font-medium text-[#52605C] hover:text-[#1E2725]"
                  >
                    Move to Historical
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Previous / Historical Medications */}
      {historicalMeds.length > 0 && (
        <section className="rounded-2xl border border-[#E2E0D8] bg-white p-5 sm:p-6 space-y-3">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-[#6D7A76]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[#52605C]">
              Previous / Historical ({historicalMeds.length})
            </h2>
          </div>
          <div className="divide-y divide-[#E2E0D8]">
            {historicalMeds.map((med) => (
              <div key={med.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-[16px] font-medium text-[#1E2725]">
                    {med.name} {med.dose}{' '}
                    {med.brandName && <span className="text-sm text-[#52605C]">({med.brandName})</span>}{' '}
                    <span className="text-sm text-[#6D7A76]">· {med.frequency}</span>
                  </p>
                  <p className="text-xs text-[#6D7A76] tabular-nums">
                    {med.startDate} to {med.endDate || 'Earlier'} · {med.timingNotes}
                    {med.referenceSource && med.referenceSource !== 'Unlinked' ? ` · ${med.referenceSource}` : ''}
                  </p>
                </div>
                <StatusLabel state="historical" />
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

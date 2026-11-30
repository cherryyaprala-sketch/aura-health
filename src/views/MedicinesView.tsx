import React, { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  FileText,
  Pill,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import type { FamilyMember, Medication } from '../types/aura';
import { identityOutcomeLabel, reconcilePrescriptions } from '../lib/clinicalSafety';
import { StatusLabel } from '../components/StatusLabel';
import { Badge, Button, Card } from '../components/ui';

interface MedicinesViewProps {
  members: FamilyMember[];
  medications: Medication[];
  onConfirmMedication: (medId: string) => void;
  onMarkHistorical: (medId: string) => void;
  onViewSourceDocument: (docId: string) => void;
  onOpenAddMedication?: (memberId: string) => void;
  onEditMedication?: (medication: Medication) => void;
  onRecordOmission?: (params: {
    patientId: string;
    omittedDrugName: string;
    explanation: string;
  }) => void;
}

export function MedicinesView({
  members,
  medications,
  onConfirmMedication,
  onMarkHistorical,
  onViewSourceDocument,
  onOpenAddMedication,
  onEditMedication,
  onRecordOmission,
}: MedicinesViewProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string>(members[0]?.id || 'mem-ramesh');
  const [showHistorical, setShowHistorical] = useState(false);

  const selectedMember = members.find((m) => m.id === selectedMemberId) || members[0];
  const memberMeds = medications.filter((m) => m.memberId === selectedMember.id);

  const pendingMeds = memberMeds.filter((m) => m.status === 'needs_confirmation');
  const activeMeds = memberMeds.filter((m) => m.status === 'active');
  const historicalMeds = memberMeds.filter((m) => m.status === 'historical');
  const outdatedMeds = memberMeds.filter((m) => m.verificationState === 'outdated');

  // Prescription Comparison for Ramesh Rao (July GP Rx vs Oct 28 Cardiology Rx)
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
    <div className="space-y-6 sm:space-y-8">
      {/* Header & Clinical Overview */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="inline-flex h-6 items-center gap-1.5 rounded-md bg-[#E9F2F0] px-2 text-xs font-semibold text-[#0E4841]">
              <Pill className="h-3.5 w-3.5 text-[#176B61]" aria-hidden="true" />
              Prescription Memory &amp; Invariants
            </span>
            <span className="text-xs text-[#667772]">· Verified Caregiver View</span>
          </div>
          <h1 className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-3xl font-bold tracking-tight text-[#1B2422]">
            Medicines &amp; Regimens
          </h1>
          <p className="mt-1 text-sm sm:text-base text-[#485652] max-w-2xl leading-relaxed">
            Authoritative family medicine memory with explicit verification status, brand-to-generic clinical molecules, and prescription omission safeguards.
          </p>
        </div>

        {/* Quick summary badges & Actions */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Badge variant="teal" icon={<CheckCircle2 className="h-3 w-3" />}>
            {activeMeds.length} Active Verified
          </Badge>
          {pendingMeds.length > 0 && (
            <Badge variant="amber" icon={<AlertTriangle className="h-3 w-3" />}>
              {pendingMeds.length} Needs Review
            </Badge>
          )}
          {onOpenAddMedication && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onOpenAddMedication(selectedMember.id)}
              icon={<Plus className="h-3.5 w-3.5" />}
              className="ml-1"
            >
              Add Medication
            </Button>
          )}
        </div>
      </div>

      {/* Member Selector Switcher */}
      <div className="flex flex-wrap items-center gap-2 border-b border-[#E3DFD5] pb-3" role="tablist" aria-label="Family Member Selection">
        {members.map((m) => {
          const isSelected = selectedMember.id === m.id;
          const count = medications.filter((med) => med.memberId === m.id && med.status === 'active').length;
          return (
            <button
              key={m.id}
              role="tab"
              aria-selected={isSelected}
              type="button"
              onClick={() => setSelectedMemberId(m.id)}
              className={`min-h-[42px] inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-all duration-150 select-none ${
                isSelected
                  ? 'bg-[#176B61] text-white shadow-xs'
                  : 'border border-[#E3DFD5] bg-white text-[#485652] hover:bg-[#F2EFEA] hover:text-[#1B2422]'
              }`}
            >
              <span>{m.familyRoleLabel} · {m.fullName.split(' ')[0]}</span>
              <span
                className={`inline-flex items-center justify-center rounded-full px-1.5 py-0.2 text-[11px] font-mono font-medium ${
                  isSelected ? 'bg-white/25 text-white' : 'bg-[#E3DFD5] text-[#485652]'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Prescription Comparison & Omission Safety Panel (Ramesh Rao Example) */}
      {comparison && (
        <section
          aria-labelledby="comparison-heading"
          className="rounded-2xl border-2 border-[#E3DFD5] bg-white p-5 sm:p-7 shadow-xs space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E3DFD5] pb-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="inline-flex items-center gap-1 rounded bg-[#FFFBEB] px-2 py-0.5 text-xs font-bold text-[#92400E] border border-[#FDE68A]">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Prescription Omission Invariant Check
                </span>
                <span className="text-xs text-[#667772]">Dual-Source Reconciliation</span>
              </div>
              <h2 id="comparison-heading" className="font-['Plus_Jakarta_Sans'] text-lg sm:text-xl font-bold text-[#1B2422]">
                July GP Regimen vs. Oct 28 Cardiology Prescription
              </h2>
              <p className="text-xs sm:text-sm text-[#485652] mt-0.5">
                Specialist prescriptions frequently omit pre-existing chronic medications. AURA alerts you before any medication is accidentally dropped.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => onViewSourceDocument('doc-ramesh-oct-cardio')}
              icon={<FileText className="h-3.5 w-3.5" />}
              className="shrink-0 whitespace-nowrap"
            >
              View Oct 28 Rx
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Dose Adjustments */}
            {comparison.doseChanged.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB]/70 p-4 space-y-2 flex flex-col justify-between"
              >
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#92400E] uppercase tracking-wider">
                    Dose Adjustment Detected
                  </span>
                  <p className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#1B2422] mt-0.5">
                    {item.name}
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-sm font-mono text-[#485652]">
                    <span className="line-through text-[#667772]">{item.previousDose}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#B45309]" aria-hidden="true" />
                    <span className="font-bold text-[#1B2422] bg-white px-2 py-0.5 rounded border border-[#FDE68A]">
                      {item.latestDose}
                    </span>
                  </div>
                </div>
                <p className="text-xs text-[#667772] pt-2 border-t border-[#FDE68A]/60">
                  Frequency: <strong className="text-[#1B2422] font-semibold">{item.frequency}</strong>
                </p>
              </div>
            ))}

            {/* 2. Newly Added Medicines */}
            {comparison.added.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-[#C2DFD9] bg-[#E9F2F0]/60 p-4 space-y-2 flex flex-col justify-between"
              >
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E4841] uppercase tracking-wider">
                    Newly Added to Regimen
                  </span>
                  <p className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#1B2422] mt-0.5">
                    {item.name} <span className="font-mono text-sm font-normal text-[#485652]">({item.dose})</span>
                  </p>
                  <p className="text-xs text-[#485652] mt-1.5 leading-relaxed">
                    Initiated by specialist on Oct 28. Pending primary doctor confirmation before setting as chronic routine.
                  </p>
                </div>
                <p className="text-xs text-[#0E4841] pt-2 border-t border-[#C2DFD9]/60 font-medium">
                  {item.frequency}
                </p>
              </div>
            ))}

            {/* 3. Omission Safety Checks */}
            {comparison.notListedInLatest.map((item) => (
              <div
                key={item.name}
                className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2]/60 p-4 space-y-2 flex flex-col justify-between"
              >
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#991B1B] uppercase tracking-wider">
                    <AlertCircle className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
                    Omission Safeguard Active
                  </span>
                  <p className="font-['Plus_Jakarta_Sans'] text-base font-bold text-[#1B2422] mt-0.5">
                    {item.name} <span className="font-mono text-sm font-normal text-[#485652]">({item.dose})</span>
                  </p>
                  <p className="text-xs text-[#7F1D1D] mt-1.5 leading-relaxed">
                    {item.statusMessage}
                  </p>
                </div>
                <div className="pt-2 border-t border-[#FCA5A5]/60 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[#991B1B] font-semibold">
                    Preserved in active records until explicitly discontinued.
                  </span>
                  {onRecordOmission && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        onRecordOmission({
                          patientId: selectedMember.id,
                          omittedDrugName: item.name,
                          explanation: item.statusMessage,
                        })
                      }
                      className="text-xs shrink-0 bg-white border-[#FCA5A5] text-[#991B1B] hover:bg-[#FEF2F2]"
                    >
                      Log Omission Check
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Needs Confirmation Section (Unconfirmed Extracted Medicines) */}
      {pendingMeds.length > 0 && (
        <section
          aria-labelledby="pending-heading"
          className="rounded-2xl border-2 border-[#B45309] bg-white p-5 sm:p-7 shadow-xs space-y-5"
        >
          <div className="flex items-center justify-between gap-3 border-b border-[#FDE68A] pb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#FEF3C7] text-[#B45309]">
                <AlertTriangle className="h-4.5 w-4.5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="pending-heading" className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1B2422]">
                  Needs Confirmation ({pendingMeds.length})
                </h2>
                <p className="text-xs text-[#485652]">
                  Extracted from recent records. Staged out of Emergency Profile until a caregiver verifies.
                </p>
              </div>
            </div>
            <span className="rounded-md bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold text-[#92400E] border border-[#FDE68A]">
              Caregiver Action Required
            </span>
          </div>

          <div className="divide-y divide-[#E3DFD5]">
            {pendingMeds.map((med) => (
              <div
                key={med.id}
                className="py-4.5 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1B2422]">
                      {med.name}
                    </span>
                    <span className="font-mono text-sm font-semibold text-[#176B61] bg-[#E9F2F0] px-2 py-0.5 rounded">
                      {med.dose}
                    </span>
                    {med.brandName && (
                      <span className="text-xs font-semibold text-[#485652] bg-[#F2EFEA] border border-[#E3DFD5] px-2 py-0.5 rounded">
                        Brand: {med.brandName}
                      </span>
                    )}
                    <StatusLabel state="needs_confirmation" />
                  </div>

                  <p className="text-xs sm:text-sm text-[#485652]">
                    Active Molecule: <strong className="font-semibold text-[#1B2422]">{med.genericName || med.name}</strong>
                    {med.formPackaging ? ` · ${med.formPackaging}` : ''}
                  </p>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#667772]">
                    <span className="font-medium text-[#1B2422]">{med.frequency}</span>
                    {med.timingNotes && <span>· {med.timingNotes}</span>}
                    {med.referenceSource && (
                      <span>
                        · Reference: {identityOutcomeLabel(med.identityOutcome)} ({med.referenceSource})
                      </span>
                    )}
                  </div>

                  {med.changeNote && (
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#92400E] bg-[#FFFBEB] px-2.5 py-1 rounded-md border border-[#FDE68A]">
                      <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{med.changeNote}</span>
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-[#E3DFD5]">
                  {med.sourceDocId && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onViewSourceDocument(med.sourceDocId!)}
                      icon={<FileText className="h-3.5 w-3.5" />}
                    >
                      Source
                    </Button>
                  )}
                  {onEditMedication && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onEditMedication(med)}
                      icon={<Edit3 className="h-3.5 w-3.5" />}
                    >
                      Edit
                    </Button>
                  )}
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => onConfirmMedication(med.id)}
                    icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  >
                    Confirm as Active
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Active Verified Medicines Section */}
      <section
        aria-labelledby="active-heading"
        className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-7 shadow-xs space-y-5"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E3DFD5] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#E9F2F0] text-[#176B61]">
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2 id="active-heading" className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1B2422]">
                Active Verified Medicines ({activeMeds.length})
              </h2>
              <p className="text-xs text-[#485652]">
                Included in Doctor Briefs and emergency summaries for {selectedMember.fullName}.
              </p>
            </div>
          </div>
          <span className="text-xs text-[#667772]">
            Patient: <strong className="text-[#1B2422]">{selectedMember.fullName}</strong> ({selectedMember.bloodGroup})
          </span>
        </div>

        {activeMeds.length === 0 ? (
          <div className="py-8 text-center text-sm text-[#667772] bg-[#F8F7F4] rounded-xl border border-[#E3DFD5]">
            No verified active daily medicines recorded for {selectedMember.fullName}.
          </div>
        ) : (
          <div className="divide-y divide-[#E3DFD5]">
            {activeMeds.map((med) => (
              <div
                key={med.id}
                className="py-4.5 first:pt-0 last:pb-0 flex flex-col lg:flex-row lg:items-start justify-between gap-4"
              >
                <div className="space-y-2 min-w-0 flex-1">
                  {/* Row 1: Medicine Name & Dose & Status */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-['Plus_Jakarta_Sans'] text-lg font-bold text-[#1B2422]">
                      {med.name}
                    </span>
                    <span className="font-mono text-sm font-bold text-[#176B61] bg-[#E9F2F0] px-2.5 py-0.5 rounded-md border border-[#C2DFD9]">
                      {med.dose}
                    </span>
                    {med.brandName && (
                      <span className="text-xs font-semibold text-[#485652] bg-[#F2EFEA] border border-[#E3DFD5] px-2 py-0.5 rounded">
                        Trade name: {med.brandName}
                      </span>
                    )}
                    <StatusLabel state={med.verificationState} />
                  </div>

                  {/* Row 2: Clinical Molecule & Packaging */}
                  <p className="text-xs sm:text-sm text-[#485652]">
                    Generic Molecule:{' '}
                    <strong className="font-semibold text-[#1B2422]">{med.genericName || med.name}</strong>
                    {med.formPackaging ? (
                      <span className="text-[#667772]"> · {med.formPackaging}</span>
                    ) : null}
                  </p>

                  {/* Row 3: Frequency & Timing Instructions */}
                  <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-[#1B2422]">
                    <span className="inline-flex items-center gap-1 rounded bg-[#F2EFEA] px-2.5 py-1 font-semibold text-[#1B2422]">
                      <Clock className="h-3.5 w-3.5 text-[#176B61]" aria-hidden="true" />
                      {med.frequency}
                    </span>
                    {med.timingNotes && (
                      <span className="text-[#485652] italic">{med.timingNotes}</span>
                    )}
                  </div>

                  {/* Row 4: Provenance, Reference Check & Prescriber */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#667772] pt-0.5">
                    <span className="font-mono">Since {med.startDate}</span>
                    <span>· Prescribed by <strong className="text-[#1B2422]">{med.prescribedBy || 'Primary Physician'}</strong></span>
                    {med.referenceSource && med.referenceSource !== 'Unlinked' && (
                      <span className="inline-flex items-center gap-1 text-[#0E4841]">
                        · Ref: {identityOutcomeLabel(med.identityOutcome)} ({med.referenceSource})
                      </span>
                    )}
                  </div>

                  {/* Omission Warning Pill */}
                  {med.omissionFlag && med.changeNote && (
                    <div className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#FEF3C7] px-3 py-1.5 text-xs font-semibold text-[#92400E] border border-[#FDE68A]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{med.changeNote}</span>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 shrink-0 pt-2 lg:pt-0">
                  {med.sourceDocId && (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onViewSourceDocument(med.sourceDocId!)}
                      icon={<FileText className="h-3.5 w-3.5" />}
                    >
                      Source
                    </Button>
                  )}
                  {onEditMedication && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => onEditMedication(med)}
                      icon={<Edit3 className="h-3.5 w-3.5" />}
                    >
                      Edit
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => onMarkHistorical(med.id)}
                    className="text-[#667772] hover:text-[#B91C1C]"
                  >
                    Move to Historical
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Outdated / Review Recommended Section (if present) */}
      {outdatedMeds.length > 0 && (
        <section className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB]/50 p-5 space-y-3">
          <div className="flex items-center gap-2 text-[#92400E]">
            <AlertCircle className="h-4.5 w-4.5 shrink-0" />
            <h3 className="text-sm font-bold">Prescription Review Stale ({outdatedMeds.length})</h3>
          </div>
          <p className="text-xs text-[#485652] leading-relaxed">
            These medications have not been re-verified in over 6 months. Consider showing this list to {selectedMember.fullName}&apos;s doctor at your next appointment.
          </p>
        </section>
      )}

      {/* Previous / Historical Medications Accordion / Toggle */}
      {historicalMeds.length > 0 && (
        <section
          aria-labelledby="historical-heading"
          className="rounded-2xl border border-[#E3DFD5] bg-white p-5 sm:p-6 shadow-xs space-y-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Clock className="h-4.5 w-4.5 text-[#667772]" aria-hidden="true" />
              <h2 id="historical-heading" className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg font-bold text-[#485652]">
                Past &amp; Historical Regimens ({historicalMeds.length})
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowHistorical(!showHistorical)}
            >
              {showHistorical ? 'Hide Historical' : 'Show All Past Medicines'}
            </Button>
          </div>

          {showHistorical && (
            <div className="divide-y divide-[#E3DFD5] pt-2">
              {historicalMeds.map((med) => (
                <div
                  key={med.id}
                  className="py-3.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                >
                  <div className="space-y-1">
                    <p className="font-medium text-[#1B2422]">
                      <span className="font-bold">{med.name}</span> <span className="font-mono text-xs">{med.dose}</span>
                      {med.brandName && <span className="text-[#667772]"> ({med.brandName})</span>}
                      <span className="text-[#667772]"> · {med.frequency}</span>
                    </p>
                    <p className="text-xs text-[#667772] font-mono">
                      {med.startDate} to {med.endDate || 'Superseded'}
                      {med.timingNotes ? ` · Note: ${med.timingNotes}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <StatusLabel state="historical" />
                    {onEditMedication && (
                      <button
                        type="button"
                        onClick={() => onEditMedication(med)}
                        className="text-xs font-semibold text-[#176B61] hover:underline flex items-center gap-1"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit
                      </button>
                    )}
                    {med.sourceDocId && (
                      <button
                        type="button"
                        onClick={() => onViewSourceDocument(med.sourceDocId!)}
                        className="text-xs font-semibold text-[#176B61] hover:underline"
                      >
                        Source
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Clinical Disclaimer Footer */}
      <div className="rounded-xl border border-[#E3DFD5] bg-[#F8F7F4] p-4 text-xs text-[#667772] space-y-1 leading-relaxed">
        <p className="font-semibold text-[#1B2422]">Clinical Provenance &amp; Safety Boundary:</p>
        <p>
          AURA Health documents and compares prescriptions from uploaded physician records. It never invents dosages, generates clinical advice, or discontinues prescribed therapies. Always consult your attending doctor before modifying any medication regimen.
        </p>
      </div>
    </div>
  );
}

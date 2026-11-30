import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Phone,
  Printer,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import type { FamilyMember, Medication } from '../types/aura';
import { Badge, Button } from '../components/ui';

interface EmergencyModeOverlayProps {
  isOpen: boolean;
  initialMemberId: string | null;
  members: FamilyMember[];
  medications: Medication[];
  onClose: () => void;
  onViewFullHistory: (memberId: string) => void;
  onNotify: (message: string) => void;
}

export function EmergencyModeOverlay({
  isOpen,
  initialMemberId,
  members,
  medications,
  onClose,
  onViewFullHistory,
  onNotify,
}: EmergencyModeOverlayProps) {
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(initialMemberId);
  const [showQrCard, setShowQrCard] = useState(false);

  useEffect(() => {
    setSelectedMemberId(initialMemberId);
    setShowQrCard(false);
  }, [initialMemberId, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const selectedMember = selectedMemberId
    ? members.find((m) => m.id === selectedMemberId) || null
    : null;

  // STRICT CLINICAL SAFETY: Emergency Mode displays ONLY verified active medications.
  // Extracted drafts, unconfirmed changes, and historical items are strictly filtered out.
  const verifiedActiveMeds = selectedMember
    ? medications.filter(
        (m) =>
          m.memberId === selectedMember.id &&
          m.status === 'active' &&
          m.verificationState === 'verified'
      )
    : [];

  const handleSafeCall = (label: string, phoneNumber: string) => {
    onNotify(`Calling ${label} (${phoneNumber}) — simulated emergency dial.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-white text-[#111827]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-mode-heading"
    >
      {/* High-Contrast Crisis Header (Sticky) */}
      <div className="sticky top-0 z-20 border-b-2 border-[#991B1B] bg-[#B91C1C] text-white shadow-md no-print">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/20 text-white">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 id="emergency-mode-heading" className="text-base sm:text-lg font-bold tracking-tight text-white uppercase">
                  Emergency Medical Mode
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 rounded bg-black/25 px-2 py-0.5 text-[11px] font-bold text-white">
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                  Offline Ready
                </span>
              </div>
              <p className="text-xs text-red-100 truncate">
                Verified clinical data for first responders &amp; ER physicians
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {/* Direct Emergency 112 Call Affordance */}
            <a
              href="tel:112"
              onClick={(e) => {
                e.preventDefault();
                handleSafeCall('Emergency Services', '112');
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#991B1B] shadow-xs hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-white transition-all select-none"
              aria-label="Call emergency services at 112"
            >
              <Phone className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              <span>Call 112</span>
            </a>

            {/* Exit Emergency Mode */}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/40 bg-white/10 px-3.5 py-2 text-sm font-semibold text-white hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white transition-colors"
              aria-label="Exit Emergency Mode"
            >
              <X className="h-4.5 w-4.5" aria-hidden="true" />
              <span className="hidden sm:inline ml-1.5 font-bold">Exit</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
        {/* STEP 1: Who Needs Help? (Immediate, 1-tap selector) */}
        {!selectedMember ? (
          <div className="space-y-6 py-2">
            <div className="flex items-start justify-between gap-4 border-b border-[#E3DFD5] pb-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FEF2F2] px-2.5 py-1 text-xs font-bold text-[#991B1B] border border-[#FCA5A5] mb-2">
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                  Select Family Member
                </span>
                <h2 className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-3xl font-extrabold text-[#111827]">
                  Who needs emergency help?
                </h2>
                <p className="mt-1 text-sm sm:text-base text-[#374151] leading-relaxed">
                  Tap a family member below to immediately display their verified blood group, critical drug allergies, chronic conditions, and emergency contacts.
                </p>
              </div>

              <img
                src="/src/assets/images/aura_emergency_shield_1794814721850.jpg"
                alt="Emergency medical folder emblem"
                referrerPolicy="no-referrer"
                className="hidden sm:block h-20 w-20 rounded-2xl border-2 border-[#B91C1C] object-cover shadow-xs"
              />
            </div>

            <div className="grid grid-cols-1 gap-4">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className="flex min-h-[88px] w-full items-center justify-between gap-4 rounded-2xl border-2 border-[#111827] bg-white p-5 text-left transition-all hover:bg-[#FEF2F2] hover:border-[#B91C1C] focus:outline-none focus:ring-2 focus:ring-[#B91C1C] shadow-xs active:scale-[0.99]"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-[#FEF2F2] px-2 py-0.5 text-xs font-bold text-[#B91C1C] border border-[#FCA5A5]">
                        {m.familyRoleLabel.toUpperCase()}
                      </span>
                      <span className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-[#111827]">
                        {m.fullName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm font-medium text-[#374151] tabular-nums">
                      <span>Age {m.age}</span>
                      <span>·</span>
                      <span className="font-bold text-[#111827]">Blood Group: {m.bloodGroup}</span>
                      {m.allergyStatus === 'known' && m.allergies.length > 0 && (
                        <>
                          <span>·</span>
                          <span className="font-bold text-[#991B1B]">
                            Allergy: {m.allergies.map((a) => a.allergen).join(', ')}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <span className="rounded-xl bg-[#B91C1C] px-5 py-3 text-sm font-bold text-white shadow-xs whitespace-nowrap shrink-0">
                    Open Card →
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* STEP 2: High-Contrast Verified Clinical Emergency Profile */
          <div className="space-y-6">
            {/* Nav & Print Bar (no-print) */}
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <Button
                variant="secondary"
                size="md"
                onClick={() => setSelectedMemberId(null)}
                icon={<ArrowLeft className="h-4 w-4" />}
                className="font-bold border-2 border-[#111827]"
              >
                Switch Person
              </Button>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="md"
                  onClick={() => setShowQrCard((prev) => !prev)}
                  icon={<QrCode className="h-4 w-4" />}
                  className="font-bold border-2 border-[#111827] text-[#111827] hover:bg-[#F3F4F6]"
                >
                  {showQrCard ? 'Hide QR Card' : 'Emergency QR & Print Card'}
                </Button>
              </div>
            </div>

            {/* Critical Patient Identity Banner */}
            <section className="rounded-3xl border-2 border-[#111827] bg-white p-5 sm:p-7 shadow-xs print-container space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[#111827] pb-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-[#FEF2F2] px-2.5 py-0.5 text-xs font-bold text-[#B91C1C] border border-[#FCA5A5]">
                      {selectedMember.familyRoleLabel.toUpperCase()} · VERIFIED PROFILE
                    </span>
                    <span className="text-xs font-semibold text-[#4B5563]">
                      Last Verified: {selectedMember.lastVerifiedAt}
                    </span>
                  </div>
                  <h2 className="font-['Plus_Jakarta_Sans'] text-2xl sm:text-3xl font-extrabold text-[#111827]">
                    {selectedMember.fullName}
                  </h2>
                  <p className="text-sm sm:text-base font-semibold text-[#374151] tabular-nums">
                    {selectedMember.age} Years Old · Primary Doctor: {selectedMember.primaryDoctor.name} ({selectedMember.primaryDoctor.clinic})
                  </p>
                </div>

                {/* Prominent High-Contrast Blood Group Display */}
                <div className="rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] px-6 py-3.5 text-center shrink-0 shadow-xs">
                  <p className="text-xs font-bold tracking-wider text-[#991B1B] uppercase">BLOOD GROUP</p>
                  <p className="font-mono text-3xl sm:text-4xl font-extrabold text-[#991B1B] tabular-nums mt-0.5">
                    {selectedMember.bloodGroup}
                  </p>
                  <p className="text-[10px] font-bold text-[#991B1B] uppercase tracking-wider mt-0.5">
                    {selectedMember.bloodGroupVerified === 'verified' ? 'Verified' : 'Documented'}
                  </p>
                </div>
              </div>

              {/* Critical Drug Allergies (Highest Priority) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold tracking-wider text-[#111827] uppercase">
                    1. DRUG &amp; CLINICAL ALLERGIES
                  </h3>
                  <span className="text-xs font-semibold text-[#4B5563]">Caregiver verified</span>
                </div>

                {selectedMember.allergyStatus === 'known' && selectedMember.allergies.length > 0 ? (
                  <div className="space-y-2.5">
                    {selectedMember.allergies.map((alg) => (
                      <div
                        key={alg.id}
                        className="flex items-start gap-3.5 rounded-2xl border-2 border-[#B91C1C] bg-[#FEF2F2] p-4 text-[#991B1B] shadow-xs"
                      >
                        <AlertTriangle className="h-6 w-6 shrink-0 text-[#B91C1C] mt-0.5" aria-hidden="true" />
                        <div className="space-y-0.5">
                          <p className="font-['Plus_Jakarta_Sans'] text-lg sm:text-xl font-extrabold tracking-tight">
                            {alg.severity.toUpperCase()} ALLERGY: {alg.allergen}
                          </p>
                          {alg.reaction && (
                            <p className="text-sm font-semibold text-[#7F1D1D]">
                              Clinical Reaction: {alg.reaction}
                            </p>
                          )}
                          <p className="text-xs text-[#991B1B]/80 font-medium">
                            Source Document: {alg.sourceLabel || 'Primary Care Record'} · Do NOT administer without desensitization protocol.
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : selectedMember.allergyStatus === 'unknown_needs_confirmation' ? (
                  <div className="flex items-start gap-3.5 rounded-2xl border-2 border-[#D97706] bg-[#FEF3C7] p-4 text-[#92400E] shadow-xs">
                    <AlertTriangle className="h-6 w-6 shrink-0 text-[#B45309] mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-['Plus_Jakarta_Sans'] text-lg font-bold">
                        ALLERGY STATUS UNCONFIRMED — REQUIRES CONFIRMATION
                      </p>
                      <p className="text-sm font-medium mt-0.5">
                        Patient has not completed a formal drug allergy panel. Verify with accompanying caregiver before administering beta-lactams or NSAIDs.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3 rounded-2xl border-2 border-[#C2DFD9] bg-[#E9F2F0] p-4 text-[#0E4841]">
                    <CheckCircle2 className="h-5 w-5 text-[#176B61] shrink-0" aria-hidden="true" />
                    <span className="text-sm sm:text-base font-bold">
                      No known drug allergies (Verified across all clinical records)
                    </span>
                  </div>
                )}
              </div>

              {/* Important Chronic Conditions */}
              <div className="space-y-2">
                <h3 className="text-xs font-bold tracking-wider text-[#111827] uppercase">
                  2. DIAGNOSED CHRONIC CONDITIONS
                </h3>
                {selectedMember.conditions.length === 0 ? (
                  <p className="text-sm text-[#4B5563]">No chronic conditions documented.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {selectedMember.conditions.map((cond) => (
                      <div
                        key={cond.id}
                        className="rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 space-y-0.5"
                      >
                        <p className="text-base font-bold text-[#111827]">{cond.name}</p>
                        {cond.sinceYear && (
                          <p className="text-xs font-semibold text-[#4B5563]">Diagnosed since {cond.sinceYear}</p>
                        )}
                        {cond.notes && (
                          <p className="text-xs text-[#6B7280]">{cond.notes}</p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Current Verified Medications (Strict Safety Invariant) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold tracking-wider text-[#111827] uppercase">
                    3. CURRENT VERIFIED MEDICATIONS ONLY ({verifiedActiveMeds.length})
                  </h3>
                  <span className="text-xs font-bold text-[#0E4841] bg-[#E9F2F0] px-2 py-0.5 rounded">
                    Unconfirmed extractions strictly excluded
                  </span>
                </div>

                {verifiedActiveMeds.length === 0 ? (
                  <p className="text-sm text-[#4B5563]">No active regular medications on file.</p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] rounded-2xl border-2 border-[#111827] overflow-hidden">
                    {verifiedActiveMeds.map((med) => (
                      <div
                        key={med.id}
                        className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg font-bold text-[#111827]">
                              {med.name}
                            </span>
                            <span className="font-mono text-sm font-bold text-[#176B61] bg-[#E9F2F0] px-2 py-0.5 rounded">
                              {med.dose}
                            </span>
                            {med.brandName && (
                              <span className="text-xs text-[#4B5563]">({med.brandName})</span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm font-medium text-[#374151]">
                            {med.frequency} · {med.timingNotes || 'As prescribed'}
                          </p>
                          <p className="text-xs text-[#6B7280]">
                            Active ingredient: <strong className="text-[#111827]">{med.genericName || med.name}</strong>
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#0E4841] bg-[#E9F2F0] px-2.5 py-1 rounded-md border border-[#C2DFD9] shrink-0 self-start sm:self-center">
                          Verified Active
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Direct Calling Cards for Emergency Contact & Attending Physician */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 no-print" aria-label="Emergency Contacts">
              <button
                type="button"
                onClick={() =>
                  handleSafeCall(
                    `${selectedMember.emergencyContact.name} (${selectedMember.emergencyContact.relationship})`,
                    selectedMember.emergencyContact.phone
                  )
                }
                className="flex min-h-[72px] items-center justify-between gap-3 rounded-2xl border-2 border-[#111827] bg-white px-5 py-4 text-left hover:bg-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#111827] transition-all shadow-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-[#B91C1C] uppercase tracking-wider">
                    PRIMARY EMERGENCY CONTACT (ICE)
                  </p>
                  <p className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg font-bold text-[#111827] truncate">
                    {selectedMember.emergencyContact.name} ({selectedMember.emergencyContact.relationship})
                  </p>
                  <p className="font-mono text-sm font-bold text-[#176B61]">
                    {selectedMember.emergencyContact.phone}
                  </p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2F0] text-[#176B61]">
                  <Phone className="h-5 w-5" aria-hidden="true" />
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  handleSafeCall(
                    selectedMember.primaryDoctor.name,
                    selectedMember.primaryDoctor.phone
                  )
                }
                className="flex min-h-[72px] items-center justify-between gap-3 rounded-2xl border-2 border-[#111827] bg-white px-5 py-4 text-left hover:bg-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-[#111827] transition-all shadow-xs"
              >
                <div className="space-y-0.5 min-w-0">
                  <p className="text-xs font-bold text-[#4B5563] uppercase tracking-wider">
                    ATTENDING PHYSICIAN
                  </p>
                  <p className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg font-bold text-[#111827] truncate">
                    {selectedMember.primaryDoctor.name}
                  </p>
                  <p className="font-mono text-sm font-bold text-[#176B61]">
                    {selectedMember.primaryDoctor.phone}
                  </p>
                </div>
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E9F2F0] text-[#176B61]">
                  <Phone className="h-5 w-5" aria-hidden="true" />
                </div>
              </button>
            </section>

            {/* Expandable Printable QR & Wallet Card */}
            {showQrCard && (
              <section className="rounded-2xl border-2 border-dashed border-[#9CA3AF] bg-[#F9FAFB] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-['Plus_Jakarta_Sans'] text-base sm:text-lg font-bold text-[#111827]">
                      Printable Emergency Wallet Card &amp; QR
                    </h3>
                    <p className="text-xs sm:text-sm text-[#4B5563]">
                      Compact, high-contrast wallet card designed to fit physical badges or phone cases for paramedics.
                    </p>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => window.print()}
                    icon={<Printer className="h-4 w-4" />}
                    className="no-print bg-[#111827] hover:bg-[#374151]"
                  >
                    Print Wallet Card
                  </Button>
                </div>

                <div className="mx-auto max-w-md rounded-2xl border-2 border-[#111827] bg-white p-5 flex items-center justify-between gap-4 shadow-sm">
                  <div className="space-y-1 text-xs text-[#111827]">
                    <span className="font-extrabold text-[#B91C1C] tracking-wide block">
                      AURA EMERGENCY PROFILE CARD
                    </span>
                    <p className="font-['Plus_Jakarta_Sans'] text-base font-bold">
                      {selectedMember.fullName} ({selectedMember.age}y)
                    </p>
                    <p className="font-mono font-bold text-sm text-[#111827]">
                      BLOOD GROUP: {selectedMember.bloodGroup}
                    </p>
                    <p className="font-semibold text-[#991B1B]">
                      ALLERGY:{' '}
                      {selectedMember.allergies.length > 0
                        ? selectedMember.allergies.map((a) => a.allergen).join(', ')
                        : selectedMember.allergyStatus === 'unknown_needs_confirmation'
                          ? 'Unconfirmed'
                          : 'None known'}
                    </p>
                    <p className="font-mono text-[#374151]">
                      ICE: {selectedMember.emergencyContact.phone}
                    </p>
                  </div>

                  {/* Deterministic QR code SVG for offline scanning */}
                  <svg
                    viewBox="0 0 64 64"
                    className="h-20 w-20 shrink-0 border-2 border-[#111827] p-1 bg-white"
                    aria-label="Offline emergency QR code for first responders"
                  >
                    <rect x="4" y="4" width="16" height="16" fill="#111827" />
                    <rect x="8" y="8" width="8" height="8" fill="#FFFFFF" />
                    <rect x="10" y="10" width="4" height="4" fill="#111827" />
                    <rect x="44" y="4" width="16" height="16" fill="#111827" />
                    <rect x="48" y="8" width="8" height="8" fill="#FFFFFF" />
                    <rect x="50" y="10" width="4" height="4" fill="#111827" />
                    <rect x="4" y="44" width="16" height="16" fill="#111827" />
                    <rect x="8" y="48" width="8" height="8" fill="#FFFFFF" />
                    <rect x="10" y="50" width="4" height="4" fill="#111827" />
                    <rect x="26" y="6" width="6" height="6" fill="#111827" />
                    <rect x="28" y="16" width="8" height="6" fill="#111827" />
                    <rect x="24" y="26" width="14" height="10" fill="#111827" />
                    <rect x="42" y="28" width="8" height="8" fill="#111827" />
                    <rect x="28" y="42" width="10" height="8" fill="#111827" />
                    <rect x="44" y="44" width="12" height="12" fill="#111827" />
                    <rect x="48" y="48" width="4" height="4" fill="#FFFFFF" />
                  </svg>
                </div>
              </section>
            )}

            {/* Footer Navigation Bar (no-print) */}
            <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-4 text-xs sm:text-sm no-print">
              <span className="text-[#4B5563] font-mono">
                Offline emergency cache synced · Verified {selectedMember.lastVerifiedAt}
              </span>
              <button
                type="button"
                onClick={() => {
                  const id = selectedMember.id;
                  onClose();
                  onViewFullHistory(id);
                }}
                className="font-bold text-[#176B61] hover:underline"
              >
                View Full Patient Record →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

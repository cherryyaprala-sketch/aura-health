import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Phone,
  Printer,
  QrCode,
  ShieldAlert,
  WifiOff,
  X,
} from 'lucide-react';
import type { FamilyMember, Medication } from '../types/aura';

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

  // STRICT CLINICAL SAFETY: Emergency Mode shows ONLY verified active medications.
  const verifiedActiveMeds = selectedMember
    ? medications.filter(
        (m) => m.memberId === selectedMember.id && m.status === 'active' && m.verificationState === 'verified'
      )
    : [];

  const handleSafeCall = (label: string, phoneNumber: string) => {
    onNotify(`Calling ${label} (${phoneNumber}) — simulated tel action in prototype.`);
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-white text-[#111827]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-mode-heading"
    >
      {/* High-Contrast Emergency Header */}
      <div className="sticky top-0 z-10 border-b-2 border-[#991B1B] bg-[#B91C1C] text-white no-print">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <ShieldAlert className="h-6 w-6 shrink-0" aria-hidden="true" />
            <div>
              <h1 id="emergency-mode-heading" className="text-lg font-bold tracking-tight text-white">
                EMERGENCY MODE
              </h1>
              <p className="text-xs text-red-100 flex items-center gap-1.5">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Emergency profile available offline</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <a
              href="tel:112"
              onClick={(e) => {
                e.preventDefault();
                handleSafeCall('Emergency Helpline', '112');
              }}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#991B1B] hover:bg-red-50 whitespace-nowrap"
            >
              <Phone className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Call 112</span>
            </a>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/40 px-3 py-2 text-sm font-semibold text-white hover:bg-white/15"
              aria-label="Exit Emergency Mode"
            >
              <X className="h-5 w-5" aria-hidden="true" />
              <span className="hidden sm:inline ml-1">Exit</span>
            </button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 space-y-6">
        {/* STEP 1: Who needs help? (Immediate, <= 1 tap to critical info) */}
        {!selectedMember ? (
          <div className="space-y-6 py-2">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold text-[#111827]">
                  Who needs help?
                </h2>
                <p className="mt-1 text-[17px] text-[#374151]">
                  Tap a family member to view their verified emergency card immediately.
                </p>
              </div>
              <img
                src="/src/assets/images/aura_emergency_shield_1794814721850.jpg"
                alt="Emergency medical folder emblem"
                referrerPolicy="no-referrer"
                className="hidden sm:block h-16 w-16 rounded-xl border border-[#E5E7EB] object-cover"
              />
            </div>

            <div className="grid grid-cols-1 gap-4">
              {members.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSelectedMemberId(m.id)}
                  className="flex min-h-[84px] w-full items-center justify-between gap-4 rounded-2xl border-2 border-[#111827] bg-white p-5 text-left transition-colors hover:bg-[#FEF2F2] hover:border-[#B91C1C]"
                >
                  <div>
                    <p className="text-sm font-bold text-[#B91C1C]">{m.familyRoleLabel}</p>
                    <p className="text-2xl font-bold text-[#111827]">{m.fullName}</p>
                    <p className="text-[16px] text-[#374151] mt-0.5 tabular-nums">
                      Age {m.age} · Blood Group {m.bloodGroup}
                      {m.allergyStatus === 'known' && m.allergies.length > 0
                        ? ` · Allergy: ${m.allergies.map((a) => a.allergen).join(', ')}`
                        : ''}
                    </p>
                  </div>
                  <span className="rounded-xl bg-[#B91C1C] px-4 py-2.5 text-sm font-bold text-white whitespace-nowrap shrink-0">
                    Open Card
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          /* STEP 2: High-Contrast Verified Critical Information */
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 no-print">
              <button
                type="button"
                onClick={() => setSelectedMemberId(null)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D1D5DB] px-3.5 py-2 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Switch Person</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowQrCard((prev) => !prev)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D1D5DB] bg-white px-3.5 py-2 text-sm font-semibold text-[#111827] hover:bg-[#F3F4F6]"
                >
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                  <span>{showQrCard ? 'Hide QR & Card' : 'Emergency QR & Print Card'}</span>
                </button>
              </div>
            </div>

            {/* Patient Critical Identity Banner */}
            <section className="rounded-2xl border-2 border-[#111827] bg-white p-5 sm:p-6 print-container">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
                <div>
                  <p className="text-sm font-bold text-[#B91C1C]">
                    {selectedMember.familyRoleLabel} · Verified Emergency Profile
                  </p>
                  <h2 className="text-3xl font-bold text-[#111827] mt-0.5">
                    {selectedMember.fullName}
                  </h2>
                  <p className="text-[17px] font-medium text-[#374151] mt-1 tabular-nums">
                    Age {selectedMember.age} yrs · Last verified {selectedMember.lastVerifiedAt}
                  </p>
                </div>

                <div className="rounded-xl border-2 border-[#B91C1C] bg-[#FEF2F2] px-5 py-3 text-center shrink-0">
                  <p className="text-xs font-bold text-[#991B1B]">BLOOD GROUP</p>
                  <p className="text-3xl font-bold text-[#991B1B] tabular-nums">
                    {selectedMember.bloodGroup}
                  </p>
                </div>
              </div>

              {/* Critical Allergies */}
              <div className="mt-5">
                <h3 className="text-xs font-bold tracking-wide text-[#374151] mb-2">ALLERGIES</h3>
                {selectedMember.allergyStatus === 'known' && selectedMember.allergies.length > 0 ? (
                  <div className="space-y-2">
                    {selectedMember.allergies.map((alg) => (
                      <div
                        key={alg.id}
                        className="flex items-start gap-3 rounded-xl border-2 border-[#B91C1C] bg-[#FEF2F2] p-4 text-[#991B1B]"
                      >
                        <AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <p className="text-lg font-bold">
                            {alg.severity.toUpperCase()} ALLERGY: {alg.allergen}
                          </p>
                          {alg.reaction && <p className="text-sm font-medium">{alg.reaction}</p>}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : selectedMember.allergyStatus === 'unknown_needs_confirmation' ? (
                  <div className="flex items-start gap-3 rounded-xl border-2 border-[#D97706] bg-[#FEF3C7] p-4 text-[#92400E]">
                    <AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="text-lg font-bold">ALLERGY STATUS UNKNOWN — NEEDS CONFIRMATION</p>
                      <p className="text-sm font-medium">
                        Ask patient or family caregiver directly before administering medications.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2 rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] p-3.5 text-[#111827]">
                    <CheckCircle2 className="h-5 w-5 text-[#176B61]" aria-hidden="true" />
                    <span className="text-[16px] font-semibold">No known drug allergies (Verified)</span>
                  </div>
                )}
              </div>

              {/* Important Conditions */}
              <div className="mt-5">
                <h3 className="text-xs font-bold tracking-wide text-[#374151] mb-2">IMPORTANT CONDITIONS</h3>
                {selectedMember.conditions.length === 0 ? (
                  <p className="text-[16px] text-[#374151]">No chronic conditions documented.</p>
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {selectedMember.conditions.map((cond) => (
                      <li
                        key={cond.id}
                        className="rounded-xl border border-[#D1D5DB] bg-[#F9FAFB] px-4 py-3 text-[16px] font-semibold text-[#111827]"
                      >
                        {cond.name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Current Verified Medicines ONLY */}
              <div className="mt-5">
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xs font-bold tracking-wide text-[#374151]">CURRENT VERIFIED MEDICINES</h3>
                  <span className="text-xs font-medium text-[#374151] tabular-nums">
                    {verifiedActiveMeds.length} active
                  </span>
                </div>
                {verifiedActiveMeds.length === 0 ? (
                  <p className="text-[16px] text-[#374151]">No regular daily medications on file.</p>
                ) : (
                  <div className="divide-y divide-[#E5E7EB] rounded-xl border border-[#D1D5DB]">
                    {verifiedActiveMeds.map((med) => (
                      <div key={med.id} className="flex items-center justify-between gap-4 px-4 py-3">
                        <div>
                          <p className="text-[17px] font-bold text-[#111827]">
                            {med.name} — {med.dose}
                          </p>
                          <p className="text-sm text-[#374151]">
                            {med.frequency}
                            {med.timingNotes ? ` (${med.timingNotes})` : ''}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#0F4B44] bg-[#E8F2F0] px-2 py-1 rounded">
                          Verified
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* Primary Emergency Call Actions */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 no-print">
              <button
                type="button"
                onClick={() =>
                  handleSafeCall(
                    `${selectedMember.emergencyContact.name} (${selectedMember.emergencyContact.relationship})`,
                    selectedMember.emergencyContact.phone
                  )
                }
                className="flex min-h-[64px] items-center justify-between gap-3 rounded-2xl border-2 border-[#111827] bg-white px-5 py-4 text-left hover:bg-[#F3F4F6]"
              >
                <div>
                  <p className="text-xs font-bold text-[#4B5563]">EMERGENCY CONTACT</p>
                  <p className="text-lg font-bold text-[#111827]">
                    {selectedMember.emergencyContact.name} ({selectedMember.emergencyContact.relationship})
                  </p>
                  <p className="text-sm font-semibold text-[#176B61] tabular-nums">
                    {selectedMember.emergencyContact.phone}
                  </p>
                </div>
                <Phone className="h-6 w-6 text-[#176B61] shrink-0" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() =>
                  handleSafeCall(
                    selectedMember.primaryDoctor.name,
                    selectedMember.primaryDoctor.phone
                  )
                }
                className="flex min-h-[64px] items-center justify-between gap-3 rounded-2xl border-2 border-[#111827] bg-white px-5 py-4 text-left hover:bg-[#F3F4F6]"
              >
                <div>
                  <p className="text-xs font-bold text-[#4B5563]">PRIMARY DOCTOR</p>
                  <p className="text-lg font-bold text-[#111827]">{selectedMember.primaryDoctor.name}</p>
                  <p className="text-sm font-semibold text-[#176B61] tabular-nums">
                    {selectedMember.primaryDoctor.phone}
                  </p>
                </div>
                <Phone className="h-6 w-6 text-[#176B61] shrink-0" aria-hidden="true" />
              </button>
            </section>

            {/* QR & Printable Emergency Wallet Card Mockup */}
            {showQrCard && (
              <section className="rounded-2xl border-2 border-dashed border-[#9CA3AF] bg-[#F9FAFB] p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold text-[#111827]">
                      Printable Wallet & QR Emergency Card (Prototype Mockup)
                    </h3>
                    <p className="text-sm text-[#4B5563]">
                      Designed to fit inside a wallet or phone case for first responders.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      window.print();
                    }}
                    className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#111827] px-4 py-2 text-sm font-semibold text-white hover:bg-[#374151] no-print"
                  >
                    <Printer className="h-4 w-4" aria-hidden="true" />
                    <span>Print Emergency Card</span>
                  </button>
                </div>

                <div className="mx-auto max-w-md rounded-xl border-2 border-[#111827] bg-white p-4 flex items-center justify-between gap-4">
                  <div className="space-y-1 text-xs text-[#111827]">
                    <p className="font-bold text-[#B91C1C]">AURA EMERGENCY CARD</p>
                    <p className="text-base font-bold">{selectedMember.fullName} ({selectedMember.age}y)</p>
                    <p className="font-semibold">Blood: {selectedMember.bloodGroup}</p>
                    <p>
                      Allergy:{' '}
                      {selectedMember.allergies.length > 0
                        ? selectedMember.allergies.map((a) => a.allergen).join(', ')
                        : selectedMember.allergyStatus === 'unknown_needs_confirmation'
                          ? 'Unconfirmed'
                          : 'None known'}
                    </p>
                    <p>ICE: {selectedMember.emergencyContact.phone}</p>
                  </div>
                  {/* Crisp deterministic SVG QR mockup */}
                  <svg
                    viewBox="0 0 64 64"
                    className="h-20 w-20 shrink-0 border border-[#111827] p-1 bg-white"
                    aria-label="Simulated emergency profile QR code"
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

            {/* Secondary Action: View more history */}
            <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-4 text-sm no-print">
              <span className="text-[#4B5563] tabular-nums">
                Offline cache synced · Verified {selectedMember.lastVerifiedAt}
              </span>
              <button
                type="button"
                onClick={() => {
                  const id = selectedMember.id;
                  onClose();
                  onViewFullHistory(id);
                }}
                className="font-semibold text-[#176B61] hover:underline"
              >
                View more history
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

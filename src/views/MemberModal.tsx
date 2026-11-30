import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Heart,
  Phone,
  ShieldAlert,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import type { FamilyMember } from '../types/aura';
import { Button } from '../components/ui/Button';

export interface MemberFormData {
  fullName: string;
  familyRoleLabel: string;
  age: number;
  bloodGroup: string;
  emergencyEnabled: boolean;
  emergencyContact: {
    name: string;
    relationship: string;
    phone: string;
  };
  primaryDoctor: {
    name: string;
    specialty: string;
    clinic: string;
    phone: string;
  };
}

interface MemberModalProps {
  isOpen: boolean;
  mode: 'add' | 'edit';
  initialMember?: FamilyMember | null;
  isSaving: boolean;
  error: string | null;
  onClose: () => void;
  onSave: (data: MemberFormData) => void;
}

const COMMON_RELATIONSHIPS = [
  'Dad',
  'Mom',
  'Daughter',
  'Son',
  'Grandfather',
  'Grandmother',
  'Spouse',
  'Sister',
  'Brother',
  'Self',
  'Other',
];

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'Unknown'];

export function MemberModal({
  isOpen,
  mode,
  initialMember,
  isSaving,
  error,
  onClose,
  onSave,
}: MemberModalProps) {
  const [fullName, setFullName] = useState('');
  const [familyRoleLabel, setFamilyRoleLabel] = useState('Family Member');
  const [age, setAge] = useState<number>(45);
  const [bloodGroup, setBloodGroup] = useState('Unknown');
  const [emergencyEnabled, setEmergencyEnabled] = useState(true);

  // ICE Contact
  const [iceName, setIceName] = useState('');
  const [iceRelationship, setIceRelationship] = useState('');
  const [icePhone, setIcePhone] = useState('');

  // Primary Doctor
  const [docName, setDocName] = useState('');
  const [docSpecialty, setDocSpecialty] = useState('');
  const [docClinic, setDocClinic] = useState('');
  const [docPhone, setDocPhone] = useState('');

  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (mode === 'edit' && initialMember) {
      setFullName(initialMember.fullName || '');
      setFamilyRoleLabel(initialMember.familyRoleLabel || 'Family Member');
      setAge(initialMember.age || 45);
      setBloodGroup(initialMember.bloodGroup || 'Unknown');
      setEmergencyEnabled(initialMember.emergencyEnabled ?? true);

      setIceName(initialMember.emergencyContact?.name || '');
      setIceRelationship(initialMember.emergencyContact?.relationship || '');
      setIcePhone(initialMember.emergencyContact?.phone || '');

      setDocName(initialMember.primaryDoctor?.name || '');
      setDocSpecialty(initialMember.primaryDoctor?.specialty || '');
      setDocClinic(initialMember.primaryDoctor?.clinic || '');
      setDocPhone(initialMember.primaryDoctor?.phone || '');
    } else {
      setFullName('');
      setFamilyRoleLabel('Dad');
      setAge(50);
      setBloodGroup('Unknown');
      setEmergencyEnabled(true);

      setIceName('');
      setIceRelationship('Caregiver');
      setIcePhone('');

      setDocName('');
      setDocSpecialty('General Medicine');
      setDocClinic('');
      setDocPhone('');
    }
    setValidationError(null);
  }, [mode, initialMember, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isSaving, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const trimmedName = fullName.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setValidationError('Please enter a valid member name (at least 2 characters).');
      return;
    }

    if (age < 0 || age > 125 || !Number.isFinite(age)) {
      setValidationError('Please enter a valid age between 0 and 125.');
      return;
    }

    setValidationError(null);

    onSave({
      fullName: trimmedName,
      familyRoleLabel: familyRoleLabel.trim() || 'Family Member',
      age: Math.round(age),
      bloodGroup: bloodGroup || 'Unknown',
      emergencyEnabled,
      emergencyContact: {
        name: iceName.trim(),
        relationship: iceRelationship.trim(),
        phone: icePhone.trim(),
      },
      primaryDoctor: {
        name: docName.trim(),
        specialty: docSpecialty.trim(),
        clinic: docClinic.trim(),
        phone: docPhone.trim(),
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-modal-title"
    >
      <div className="relative w-full max-w-xl rounded-3xl border border-[#E3DFD5] bg-white shadow-2xl overflow-hidden my-8">
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-[#E3DFD5] px-6 py-4 bg-[#F8F7F4]/80">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E9F2F0] text-[#176B61]">
              <User className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="member-modal-title"
                className="text-lg font-bold text-[#1B2422] font-['Plus_Jakarta_Sans']"
              >
                {mode === 'add' ? 'Add Family Member' : `Edit ${initialMember?.fullName || 'Member'}`}
              </h2>
              <p className="text-xs text-[#485652]">
                {mode === 'add'
                  ? 'Add a new member to the family health memory vault.'
                  : 'Update verified health identity and emergency contacts.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg p-1.5 text-[#667672] hover:bg-[#E3DFD5]/50 hover:text-[#1B2422] transition-colors disabled:opacity-50"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Error Banner */}
          {(validationError || error) && (
            <div
              className="flex items-start gap-2.5 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
              role="alert"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#B91C1C] mt-0.5" aria-hidden="true" />
              <div className="space-y-0.5">
                <span className="font-bold">Cannot save member:</span>
                <p>{validationError || error}</p>
              </div>
            </div>
          )}

          {/* Core Profile Fields */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#667672]">
              Basic Identity
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <label htmlFor="member-fullname" className="text-xs font-semibold text-[#1B2422]">
                  Full Name <span className="text-[#991B1B]">*</span>
                </label>
                <input
                  id="member-fullname"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Ramesh Rao"
                  disabled={isSaving}
                  className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 py-2 text-sm text-[#1B2422] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#176B61]/20 disabled:bg-[#F3F1EC]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="member-relationship" className="text-xs font-semibold text-[#1B2422]">
                  Role in Family
                </label>
                <select
                  id="member-relationship"
                  value={familyRoleLabel}
                  onChange={(e) => setFamilyRoleLabel(e.target.value)}
                  disabled={isSaving}
                  className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-2 text-sm text-[#1B2422] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#176B61]/20 disabled:bg-[#F3F1EC]"
                >
                  {COMMON_RELATIONSHIPS.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="member-age" className="text-xs font-semibold text-[#1B2422]">
                  Age (years)
                </label>
                <input
                  id="member-age"
                  type="number"
                  min="0"
                  max="125"
                  value={age}
                  onChange={(e) => setAge(parseInt(e.target.value, 10) || 0)}
                  disabled={isSaving}
                  className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 py-2 font-mono text-sm text-[#1B2422] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#176B61]/20 disabled:bg-[#F3F1EC]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="member-bloodgroup" className="text-xs font-semibold text-[#1B2422]">
                  Blood Group
                </label>
                <select
                  id="member-bloodgroup"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  disabled={isSaving}
                  className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-2 text-sm text-[#1B2422] focus:border-[#176B61] focus:outline-none focus:ring-2 focus:ring-[#176B61]/20 disabled:bg-[#F3F1EC]"
                >
                  {BLOOD_GROUPS.map((bg) => (
                    <option key={bg} value={bg}>
                      {bg}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3 pt-6 sm:pt-7">
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={emergencyEnabled}
                    onChange={(e) => setEmergencyEnabled(e.target.checked)}
                    disabled={isSaving}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-[#C9C4B7] peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-[#176B61] rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-[#C9C4B7] after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#B91C1C]"></div>
                </label>
                <span className="text-xs font-semibold text-[#1B2422]">
                  Enable in Emergency Mode
                </span>
              </div>
            </div>
          </div>

          <div className="border-t border-[#E3DFD5] pt-4 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#667672] flex items-center gap-1.5">
              <ShieldAlert className="h-3.5 w-3.5 text-[#B91C1C]" aria-hidden="true" />
              Primary Emergency Contact (ICE)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label htmlFor="ice-name" className="text-xs text-[#485652]">
                  Contact Name
                </label>
                <input
                  id="ice-name"
                  type="text"
                  value={iceName}
                  onChange={(e) => setIceName(e.target.value)}
                  placeholder="e.g. Priya Rao"
                  disabled={isSaving}
                  className="w-full min-h-[40px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-1.5 text-xs text-[#1B2422] focus:border-[#176B61] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ice-rel" className="text-xs text-[#485652]">
                  Relationship
                </label>
                <input
                  id="ice-rel"
                  type="text"
                  value={iceRelationship}
                  onChange={(e) => setIceRelationship(e.target.value)}
                  placeholder="e.g. Daughter"
                  disabled={isSaving}
                  className="w-full min-h-[40px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-1.5 text-xs text-[#1B2422] focus:border-[#176B61] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="ice-phone" className="text-xs text-[#485652]">
                  Phone Number
                </label>
                <input
                  id="ice-phone"
                  type="tel"
                  value={icePhone}
                  onChange={(e) => setIcePhone(e.target.value)}
                  placeholder="+91 98450 11223"
                  disabled={isSaving}
                  className="w-full min-h-[40px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-1.5 font-mono text-xs text-[#1B2422] focus:border-[#176B61] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div className="border-t border-[#E3DFD5] pt-4 space-y-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#667672] flex items-center gap-1.5">
              <Heart className="h-3.5 w-3.5 text-[#176B61]" aria-hidden="true" />
              Attending Physician (Optional)
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label htmlFor="doc-name" className="text-xs text-[#485652]">
                  Doctor Name
                </label>
                <input
                  id="doc-name"
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  placeholder="e.g. Dr. K. S. Murthy"
                  disabled={isSaving}
                  className="w-full min-h-[40px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-1.5 text-xs text-[#1B2422] focus:border-[#176B61] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-spec" className="text-xs text-[#485652]">
                  Specialty
                </label>
                <input
                  id="doc-spec"
                  type="text"
                  value={docSpecialty}
                  onChange={(e) => setDocSpecialty(e.target.value)}
                  placeholder="e.g. Cardiology"
                  disabled={isSaving}
                  className="w-full min-h-[40px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-1.5 text-xs text-[#1B2422] focus:border-[#176B61] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-clinic" className="text-xs text-[#485652]">
                  Clinic / Hospital
                </label>
                <input
                  id="doc-clinic"
                  type="text"
                  value={docClinic}
                  onChange={(e) => setDocClinic(e.target.value)}
                  placeholder="e.g. Heart Institute"
                  disabled={isSaving}
                  className="w-full min-h-[40px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-1.5 text-xs text-[#1B2422] focus:border-[#176B61] focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="doc-phone" className="text-xs text-[#485652]">
                  Clinic Phone
                </label>
                <input
                  id="doc-phone"
                  type="tel"
                  value={docPhone}
                  onChange={(e) => setDocPhone(e.target.value)}
                  placeholder="+91 80 2234 5678"
                  disabled={isSaving}
                  className="w-full min-h-[40px] rounded-xl border border-[#C9C4B7] bg-white px-3 py-1.5 font-mono text-xs text-[#1B2422] focus:border-[#176B61] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Modal Footer Actions */}
          <div className="border-t border-[#E3DFD5] pt-4 flex items-center justify-end gap-3">
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={onClose}
              disabled={isSaving}
            >
              Cancel
            </Button>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={isSaving}
              icon={isSaving ? undefined : <UserCheck className="h-4 w-4" />}
            >
              {isSaving
                ? 'Saving to Database...'
                : mode === 'add'
                  ? 'Save Member'
                  : 'Save Changes'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

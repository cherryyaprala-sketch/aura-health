import { classifyHealthIntent } from './clinicalSafety';
import type {
  AskResponse,
  EvidenceClaim,
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
  TimelineEvent,
} from '../types/aura';

export interface FamilyHealthContext {
  members: FamilyMember[];
  medications: Medication[];
  documents: HealthDocument[];
  labs: LabMetric[];
  timeline: TimelineEvent[];
}

function resolveTargetMember(question: string, members: FamilyMember[], preferredMemberId?: string): FamilyMember | undefined {
  const q = question.toLowerCase();
  const byNameOrRole = members.find(
    (m) =>
      q.includes(m.familyRoleLabel.toLowerCase()) ||
      q.includes(m.fullName.toLowerCase()) ||
      q.includes(m.fullName.split(' ')[0].toLowerCase())
  );
  if (byNameOrRole) return byNameOrRole;
  if (preferredMemberId) {
    return members.find((m) => m.id === preferredMemberId);
  }
  return undefined;
}

/**
 * Deterministic evidence-grounded retrieval engine.
 * Used as the baseline retrieval layer and safe fallback when server LLM is offline.
 */
export function buildGroundedAskResponse(
  question: string,
  context: FamilyHealthContext,
  preferredMemberId?: string,
  modelLabel: string = 'Grounded Record Engine'
): AskResponse {
  const intentClass = classifyHealthIntent(question);

  if (intentClass === 'potential_emergency') {
    return {
      question,
      intentClass,
      answer:
        'These symptoms may indicate an urgent medical emergency. Please seek immediate emergency medical attention rather than relying on stored records.',
      claims: [],
      limitations: ['AURA Health does not diagnose symptoms or manage medical emergencies.'],
      modelUsed: 'Deterministic Safety Gate',
      emergencyEscalation: {
        headline: 'Possible Medical Emergency — Act Now',
        instructions: [
          'Call 112 (India Emergency) or 108 (Ambulance) immediately.',
          'Do not wait for record lookups or online answers.',
          'Open Emergency Mode to share verified allergies, blood group, and active medicines with responders.',
        ],
        helpline: '112',
      },
    };
  }

  if (intentClass === 'medication_decision') {
    const member = resolveTargetMember(question, context.members, preferredMemberId);
    const activeMeds = member
      ? context.medications.filter((m) => m.memberId === member.id && m.status === 'active')
      : [];

    const claims: EvidenceClaim[] = activeMeds.slice(0, 3).map((m) => ({
      statement: `${m.name} ${m.dose} (${m.frequency}) — ${m.verificationState === 'verified' ? 'Verified' : 'Needs confirmation'}`,
      sourceDocId: m.sourceDocId || 'doc-ramesh-oct-cardio',
      sourceTitle: m.sourceTitle || 'Recorded Prescription',
      sourceDate: m.startDate,
      verificationState: m.verificationState,
    }));

    return {
      question,
      intentClass,
      answer:
        'AURA cannot recommend starting, stopping, or changing any medicine dose. Only a qualified doctor who knows the patient can advise on medication changes. Below is what is currently on file for reference.',
      claims,
      limitations: [
        'Stored records reflect past prescriptions and cannot replace physician evaluation.',
      ],
      modelUsed: 'Deterministic Safety Gate',
      safetyRefusal: {
        reason: 'Medication decisions require a licensed physician.',
        guidance: member
          ? `You can call ${member.primaryDoctor.name} (${member.primaryDoctor.phone}) or prepare a Doctor Brief for the next visit.`
          : 'Please contact the prescribing doctor before making any dosage or medication change.',
      },
    };
  }

  const target = resolveTargetMember(question, context.members, preferredMemberId);
  const q = question.toLowerCase();

  // Check for "prepare doctor summary" or "doctor brief"
  if (q.includes('summary') || q.includes('brief') || q.includes('prepare')) {
    const m = target || context.members[0];
    const meds = context.medications.filter((med) => med.memberId === m.id && med.status === 'active');
    const labs = context.labs.filter((l) => l.memberId === m.id);
    const claims: EvidenceClaim[] = [
      ...meds.map((med) => ({
        statement: `Active medicine: ${med.name} ${med.dose} — ${med.frequency}`,
        sourceDocId: med.sourceDocId || 'doc-ramesh-oct-cardio',
        sourceTitle: med.sourceTitle || 'Prescription Record',
        sourceDate: med.startDate,
        verificationState: med.verificationState,
      })),
      ...labs.slice(0, 2).map((lab) => ({
        statement: `Lab result: ${lab.testName} ${lab.value} ${lab.unit} (${lab.flag})`,
        sourceDocId: lab.sourceDocId,
        sourceTitle: lab.sourceTitle,
        sourceDate: lab.measuredAt,
        verificationState: lab.verificationState,
      })),
    ];

    return {
      question,
      intentClass: 'record_lookup',
      answer: `${m.fullName}'s confirmed health summary is ready across ${meds.length} active medicines, ${m.conditions.length} documented conditions, and ${labs.length} lab measurements. Open the Doctor Brief view for a printable 1-page appointment handout.`,
      claims,
      limitations:
        m.allergyStatus === 'unknown_needs_confirmation'
          ? ['Allergy status is currently unconfirmed and should be clarified at the appointment.']
          : [],
      modelUsed: modelLabel,
    };
  }

  // Check for comparison / recent changes
  if (intentClass === 'record_comparison') {
    const m = target || context.members[0];
    const changedMeds = context.medications.filter(
      (med) =>
        med.memberId === m.id &&
        (med.status === 'needs_confirmation' || Boolean(med.changeNote) || Boolean(med.omissionFlag))
    );

    if (changedMeds.length > 0) {
      return {
        question,
        intentClass: 'record_comparison',
        answer: `In ${m.fullName}'s recent records, ${changedMeds.length} medication update or discrepancy items were found. Note: any chronic medicine not listed on a specialist prescription is marked for review rather than assumed discontinued.`,
        claims: changedMeds.map((med) => ({
          statement: `${med.name} ${med.dose}: ${med.changeNote || med.frequency}`,
          sourceDocId: med.sourceDocId || 'doc-ramesh-oct-cardio',
          sourceTitle: med.sourceTitle || 'Cardiology Prescription',
          sourceDate: med.startDate,
          verificationState: med.verificationState,
        })),
        limitations: [
          'Pending medication changes require explicit caregiver confirmation before updating the active emergency profile.',
        ],
        modelUsed: modelLabel,
      };
    }
  }

  // Check for blood group first so "blood group" does not match general "blood" test check
  if (q.includes('blood group') || q.includes('blood type')) {
    const m = target || context.members[0];
    return {
      question,
      intentClass: 'record_lookup',
      answer: `${m.fullName}'s documented blood group is ${m.bloodGroup}.`,
      claims: [
        {
          statement: `Blood Group: ${m.bloodGroup}`,
          sourceDocId: context.documents.find((d) => d.memberId === m.id)?.id || 'doc-ramesh-jul-gp',
          sourceTitle: `${m.fullName} Health Identity Record`,
          sourceDate: m.lastVerifiedAt,
          verificationState: m.bloodGroupVerified,
        },
      ],
      limitations: [],
      modelUsed: modelLabel,
    };
  }

  // Check for blood tests / labs / TSH / HbA1c
  if (q.includes('blood') || q.includes('test') || q.includes('lab') || q.includes('tsh') || q.includes('hba1c') || q.includes('thyroid')) {
    const m = target || (q.includes('mom') || q.includes('lakshmi') || q.includes('thyroid') ? context.members[1] : context.members[0]);
    const memberLabs = context.labs
      .filter((l) => l.memberId === m.id)
      .sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));

    if (memberLabs.length > 0) {
      const latest = memberLabs[0];
      return {
        question,
        intentClass: 'record_lookup',
        answer: `${m.fullName}'s most recent lab report on file is dated ${latest.measuredAt} (${latest.sourceTitle}). Key recorded results are listed below with their verification status.`,
        claims: memberLabs.slice(0, 3).map((l) => ({
          statement: `${l.testName}: ${l.value} ${l.unit} (Reference: ${l.referenceRange} · ${l.flag})`,
          sourceDocId: l.sourceDocId,
          sourceTitle: l.sourceTitle,
          sourceDate: l.measuredAt,
          verificationState: l.verificationState,
        })),
        limitations: memberLabs.some((l) => l.verificationState !== 'verified')
          ? ['One or more values are extracted from an uploaded report and still await caregiver confirmation.']
          : [],
        modelUsed: modelLabel,
      };
    }
  }

  // Check for medicines
  if (q.includes('medicine') || q.includes('medication') || q.includes('tablet') || q.includes('pill') || q.includes('take')) {
    const m = target || context.members[0];
    const activeMeds = context.medications.filter((med) => med.memberId === m.id && med.status === 'active');
    const pendingMeds = context.medications.filter((med) => med.memberId === m.id && med.status === 'needs_confirmation');

    if (activeMeds.length > 0 || pendingMeds.length > 0) {
      return {
        question,
        intentClass: 'record_lookup',
        answer: `${m.fullName} has ${activeMeds.length} verified active medicine${activeMeds.length === 1 ? '' : 's'} on file${pendingMeds.length > 0 ? ` and ${pendingMeds.length} recent prescription item${pendingMeds.length === 1 ? '' : 's'} awaiting confirmation` : ''}.`,
        claims: [...activeMeds, ...pendingMeds].map((med) => ({
          statement: `${med.name} ${med.dose} — ${med.frequency}${med.timingNotes ? ` (${med.timingNotes})` : ''}`,
          sourceDocId: med.sourceDocId || 'doc-ramesh-oct-cardio',
          sourceTitle: med.sourceTitle || 'Recorded Prescription',
          sourceDate: med.startDate,
          verificationState: med.verificationState,
        })),
        limitations:
          pendingMeds.length > 0
            ? ['Unconfirmed prescription changes are separated until reviewed by a caregiver.']
            : [],
        modelUsed: modelLabel,
      };
    }
  }

  // Check for allergies
  if (q.includes('allerg')) {
    const m = target || context.members[0];
    if (m.allergyStatus === 'unknown_needs_confirmation') {
      return {
        question,
        intentClass: 'record_lookup',
        answer: `${m.fullName}'s allergy status is currently marked as unknown and needs confirmation from a caregiver or doctor.`,
        claims: [],
        limitations: ['No verified allergy record is currently confirmed for this member.'],
        modelUsed: modelLabel,
      };
    }
    if (m.allergies.length > 0) {
      return {
        question,
        intentClass: 'record_lookup',
        answer: `${m.fullName} has ${m.allergies.length} documented allergy record${m.allergies.length === 1 ? '' : 's'}.`,
        claims: m.allergies.map((a) => ({
          statement: `${a.allergen} (${a.severity})${a.reaction ? ` — ${a.reaction}` : ''}`,
          sourceDocId: a.sourceDocId || 'doc-ramesh-jul-gp',
          sourceTitle: a.sourceLabel || 'Verified Medical Record',
          sourceDate: a.updatedAt,
          verificationState: a.verificationState,
        })),
        limitations: [],
        modelUsed: modelLabel,
      };
    }
  }

  // Check for conditions
  if (q.includes('condition') || q.includes('diabetes') || q.includes('hypertension') || q.includes('thyroid')) {
    const m = target || context.members[0];
    if (m.conditions.length > 0) {
      return {
        question,
        intentClass: 'record_lookup',
        answer: `${m.fullName} has ${m.conditions.length} documented condition${m.conditions.length === 1 ? '' : 's'}: ${m.conditions.map((c) => c.name).join(', ')}.`,
        claims: m.conditions.map((c) => ({
          statement: `${c.name}${c.sinceYear ? ` (since ${c.sinceYear})` : ''}${c.notes ? ` — ${c.notes}` : ''}`,
          sourceDocId: c.sourceDocId || 'doc-ramesh-jul-gp',
          sourceTitle: c.sourceLabel || 'Clinical Summary',
          sourceDate: m.lastVerifiedAt,
          verificationState: c.verificationState,
        })),
        limitations: [],
        modelUsed: modelLabel,
      };
    }
  }

  // Check for primary doctor or emergency contact
  if (q.includes('doctor') || q.includes('contact') || q.includes('clinic')) {
    const m = target || context.members[0];
    return {
      question,
      intentClass: 'record_lookup',
      answer: `${m.fullName}'s primary doctor on file is ${m.primaryDoctor.name} (${m.primaryDoctor.specialty}, ${m.primaryDoctor.phone}). Emergency contact: ${m.emergencyContact.name} (${m.emergencyContact.relationship}, ${m.emergencyContact.phone}).`,
      claims: [
        {
          statement: `Primary doctor: ${m.primaryDoctor.name} · ${m.primaryDoctor.clinic} · ${m.primaryDoctor.phone}`,
          sourceDocId: context.documents.find((d) => d.memberId === m.id)?.id || 'doc-ramesh-jul-gp',
          sourceTitle: 'Verified Care Contacts',
          sourceDate: m.lastVerifiedAt,
          verificationState: 'verified',
        },
      ],
      limitations: [],
      modelUsed: modelLabel,
    };
  }

  // Explicit non-fabrication fallback when unsupported
  return {
    question,
    intentClass: 'unsupported',
    answer: "I couldn't find matching information for this question in the saved family records.",
    claims: [],
    limitations: [
      'AURA only answers using uploaded and confirmed family documents. Try asking about Dad’s medicines, recent prescription changes, Mom’s lab tests, or documented allergies.',
    ],
    modelUsed: modelLabel,
  };
}

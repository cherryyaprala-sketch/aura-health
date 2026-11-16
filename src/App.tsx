import React, { useEffect, useState } from 'react';
import {
  INITIAL_AUDIT_LOG,
  INITIAL_DOCUMENTS,
  INITIAL_EXTRACTION_DRAFTS,
  INITIAL_LABS,
  INITIAL_MEDICATIONS,
  INITIAL_MEMBERS,
  INITIAL_TIMELINE,
} from './data/demoFamily';
import type {
  AppTab,
  AuditEntry,
  DocumentType,
  ExtractedField,
  ExtractionDraft,
  FamilyMember,
  HealthDocument,
  LabMetric,
  Medication,
  TimelineEvent,
} from './types/aura';
import { Shell } from './components/Shell';
import { SourceDocumentModal } from './components/SourceDocumentModal';
import { lookupMedicineReference } from './lib/clinicalSafety';
import {
  confirmMedicationInSupabase,
  loadFamilyWorkspace,
  markMedicationHistoricalInSupabase,
} from './lib/supabaseAdapter';
import { HomeView } from './views/HomeView';
import { FamilyView } from './views/FamilyView';
import { MemberProfileView } from './views/MemberProfileView';
import { TimelineView } from './views/TimelineView';
import { MedicinesView } from './views/MedicinesView';
import { RecordsView } from './views/RecordsView';
import { AskAuraView } from './views/AskAuraView';
import { DoctorBriefView } from './views/DoctorBriefView';
import { SettingsView } from './views/SettingsView';
import { EmergencyModeOverlay } from './views/EmergencyModeOverlay';
import { AddRecordModal } from './views/AddRecordModal';
import { ExtractionReviewModal } from './views/ExtractionReviewModal';
import { AuthProvider, useAuth } from './features/auth/AuthContext';
import { AuthScreen } from './features/auth/AuthScreen';

function AuthenticatedApp() {
  const { session, user, isDemoMode, loading, signOut, exitDemoMode } = useAuth();
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedMemberId, setSelectedMemberId] = useState<string>('mem-ramesh');
  const [askPreset, setAskPreset] = useState<{ question?: string; memberId?: string }>({});

  const [members, setMembers] = useState<FamilyMember[]>(INITIAL_MEMBERS);
  const [medications, setMedications] = useState<Medication[]>(INITIAL_MEDICATIONS);
  const [documents, setDocuments] = useState<HealthDocument[]>(INITIAL_DOCUMENTS);
  const [labs, setLabs] = useState<LabMetric[]>(INITIAL_LABS);
  const [timeline, setTimeline] = useState<TimelineEvent[]>(INITIAL_TIMELINE);
  const [drafts, setDrafts] = useState<ExtractionDraft[]>(INITIAL_EXTRACTION_DRAFTS);
  const [auditLog, setAuditLog] = useState<AuditEntry[]>(INITIAL_AUDIT_LOG);

  const [emergencyOpen, setEmergencyOpen] = useState(false);
  const [emergencyInitialMemberId, setEmergencyInitialMemberId] = useState<string | null>(null);
  const [addRecordOpen, setAddRecordOpen] = useState(false);
  const [addRecordMemberId, setAddRecordMemberId] = useState<string | undefined>(undefined);
  const [activeReviewDraftId, setActiveReviewDraftId] = useState<string | null>(null);
  const [viewingDocId, setViewingDocId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const notify = (message: string) => {
    setToastMessage(message);
  };

  useEffect(() => {
    let isMounted = true;
    loadFamilyWorkspace().then((data) => {
      if (!isMounted) return;
      setMembers(data.members);
      setMedications(data.medications);
      setDocuments(data.documents);
      setLabs(data.labs);
      setTimeline(data.timeline);
      setDrafts(data.drafts);
      setAuditLog(data.auditLog);
      if (data.source === 'supabase') {
        notify('Connected to Supabase cloud database.');
      }
    });
    return () => {
      isMounted = false;
    };
  }, [session]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F7F7F4] flex flex-col items-center justify-center p-4">
        <div className="h-10 w-10 animate-spin rounded-full border-3 border-[#176B61] border-t-transparent" />
        <p className="mt-4 text-sm text-[#52605C] font-semibold">Connecting AURA Health Caregiver Workspace...</p>
      </div>
    );
  }

  if (!session && !isDemoMode) {
    return <AuthScreen />;
  }

  const appendAudit = (action: string, scope: string, outcome: AuditEntry['outcome'] = 'allowed') => {
    const now = new Date().toISOString().slice(0, 16).replace('T', ' ');
    setAuditLog((prev) => [
      {
        id: `aud-${Date.now()}`,
        timestamp: now,
        action,
        actor: 'Caregiver (Active Session)',
        scope,
        outcome,
      },
      ...prev,
    ]);
  };

  const pendingDraftCount = drafts.filter((d) => d.status === 'pending_review').length;

  const openEmergency = (memberId: string | null = null) => {
    setEmergencyInitialMemberId(memberId);
    setEmergencyOpen(true);
    appendAudit('Opened Emergency Mode', memberId || 'Who needs help selector', 'allowed');
  };

  const handleSelectMember = (memberId: string) => {
    setSelectedMemberId(memberId);
    setActiveTab('member');
  };

  const handleOpenAsk = (presetQuestion?: string, memberId?: string) => {
    setAskPreset({ question: presetQuestion, memberId });
    setActiveTab('ask');
  };

  const handleConfirmMedication = (medId: string) => {
    const target = medications.find((m) => m.id === medId);
    if (!target) return;

    setMedications((prev) => {
      // If upgrading Telmisartan 20mg -> 40mg, move 20mg to historical
      return prev.map((m) => {
        if (m.id === medId) {
          return {
            ...m,
            status: 'active',
            verificationState: 'verified',
            changeNote: undefined,
          };
        }
        if (
          target.name.toLowerCase() === m.name.toLowerCase() &&
          m.memberId === target.memberId &&
          m.id !== target.id &&
          m.status === 'active'
        ) {
          return {
            ...m,
            status: 'historical',
            verificationState: 'historical',
            endDate: target.startDate,
            timingNotes: `Replaced by ${target.dose} on ${target.startDate}`,
          };
        }
        return m;
      });
    });

    const member = members.find((m) => m.id === target.memberId);
    appendAudit(`Confirmed medication ${target.name} ${target.dose}`, member?.fullName || 'Family');
    notify(`${target.name} ${target.dose} confirmed as an active verified medicine.`);
    void confirmMedicationInSupabase(medId);
  };

  const handleMarkHistorical = (medId: string) => {
    const target = medications.find((m) => m.id === medId);
    if (!target) return;
    setMedications((prev) =>
      prev.map((m) =>
        m.id === medId
          ? {
              ...m,
              status: 'historical',
              verificationState: 'historical',
              endDate: '2026-11-15',
            }
          : m
      )
    );
    notify(`${target.name} moved to historical medications.`);
    void markMedicationHistoricalInSupabase(medId);
  };

  const handleConfirmNoAllergies = (memberId: string) => {
    setMembers((prev) =>
      prev.map((m) =>
        m.id === memberId
          ? { ...m, allergyStatus: 'none_known', lastVerifiedAt: '2026-11-15' }
          : m
      )
    );
    const member = members.find((m) => m.id === memberId);
    appendAudit('Verified no known drug allergies', member?.fullName || 'Family');
    notify(`${member?.fullName}'s allergy status verified as No known drug allergies.`);
  };

  const handleExtractedReady = (payload: {
    memberId: string;
    title: string;
    documentType: DocumentType;
    doctorOrLab: string;
    date: string;
    rawText: string;
    fields: ExtractedField[];
    modelUsed: string;
    documentId?: string;
    storageKey?: string;
  }) => {
    const docId = payload.documentId || `doc-${Date.now()}`;
    const draftId = `ext-${Date.now()}`;
    const member = members.find((m) => m.id === payload.memberId);

    const newDoc: HealthDocument = {
      id: docId,
      memberId: payload.memberId,
      title: payload.title,
      type: payload.documentType,
      date: payload.date,
      doctorOrLab: payload.doctorOrLab,
      status: 'needs_confirmation',
      summary: `Uploaded for extraction (${payload.modelUsed}). Pending caregiver review.`,
      rawExcerpt: payload.rawText,
      extractedCount: payload.fields.length,
      storageKey: payload.storageKey,
    };

    const newDraft: ExtractionDraft = {
      id: draftId,
      memberId: payload.memberId,
      documentId: docId,
      documentTitle: payload.title,
      documentType: payload.documentType,
      createdAt: payload.date,
      attentionSummary: `${member?.familyRoleLabel || 'Family'}'s new ${payload.documentType.replace('_', ' ')} — review extraction`,
      status: 'pending_review',
      fields: payload.fields,
    };

    setDocuments((prev) => [newDoc, ...prev]);
    setDrafts((prev) => [newDraft, ...prev]);
    setAddRecordOpen(false);
    setActiveReviewDraftId(draftId);
    appendAudit(`Extracted ${payload.fields.length} candidate fields (${payload.modelUsed})`, member?.fullName || 'Family');
  };

  const handleConfirmAndPromoteDraft = (draftId: string, updatedFields: ExtractedField[]) => {
    const draft = drafts.find((d) => d.id === draftId);
    if (!draft) return;

    const member = members.find((m) => m.id === draft.memberId);

    // 1. Mark draft completed
    setDrafts((prev) =>
      prev.map((d) =>
        d.id === draftId ? { ...d, status: 'completed', fields: updatedFields } : d
      )
    );

    // 2. Promote document status to verified
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === draft.documentId
          ? {
              ...doc,
              status: 'verified',
              summary: updatedFields
                .filter((f) => f.category !== 'patient' && f.category !== 'date')
                .map((f) => `${f.label}: ${f.value}`)
                .slice(0, 2)
                .join(' · ') || doc.summary,
            }
          : doc
      )
    );

    // 3. Special handling for seeded drafts & general newly extracted medicines
    if (draft.id === 'ext-ramesh-cardio') {
      setMedications((prev) =>
        prev.map((m) => {
          if (m.id === 'med-telmisartan-new' || m.id === 'med-atorvastatin') {
            return { ...m, status: 'active', verificationState: 'verified', changeNote: undefined };
          }
          if (m.id === 'med-telmisartan-old') {
            return {
              ...m,
              status: 'historical',
              verificationState: 'historical',
              endDate: '2026-10-28',
              timingNotes: 'Replaced by Telmisartan 40mg',
            };
          }
          if (m.id === 'med-metformin') {
            return { ...m, omissionFlag: false, changeNote: undefined };
          }
          return m;
        })
      );
    } else if (draft.id === 'ext-lakshmi-lab') {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === 'mem-lakshmi'
            ? { ...m, allergyStatus: 'none_known', lastVerifiedAt: '2026-11-15' }
            : m
        )
      );
      setLabs((prev) =>
        prev.map((l) =>
          l.sourceDocId === 'doc-lakshmi-oct-lab'
            ? { ...l, verificationState: 'verified' }
            : l
        )
      );
    } else {
      // Promote any newly extracted medication fields into active verified meds
      const medFields = updatedFields.filter((f) => f.category === 'medication' && f.value.trim().length > 0);
      if (medFields.length > 0) {
        const addedMeds: Medication[] = medFields.map((f, i) => {
          const lookup = lookupMedicineReference(
            `${f.brandName || ''} ${f.activeIngredient || ''} ${f.value}`
          );
          const cleanName = f.activeIngredient || lookup.activeIngredient || f.value.split(' ')[0] || f.label;
          return {
            id: `med-promoted-${Date.now()}-${i}`,
            memberId: draft.memberId,
            name: f.value.split(' ')[0] || cleanName,
            brandName: f.brandName || lookup.brandName,
            genericName: f.activeIngredient || lookup.activeIngredient,
            dose: f.value.split(' ').slice(1).join(' ') || 'As directed',
            frequency: 'As prescribed',
            status: 'active',
            verificationState: 'verified',
            identityOutcome: f.identityOutcome || lookup.identityOutcome,
            referenceSource: f.referenceSource || lookup.referenceSource,
            startDate: draft.createdAt,
            sourceDocId: draft.documentId,
            sourceTitle: draft.documentTitle,
          };
        });
        setMedications((prev) => [...addedMeds, ...prev]);
      }
    }

    // 4. Update member verification date
    setMembers((prev) =>
      prev.map((m) =>
        m.id === draft.memberId ? { ...m, lastVerifiedAt: '2026-11-15' } : m
      )
    );

    // 5. Promote or add timeline event as Verified
    setTimeline((prev) => {
      const existing = prev.some((t) => t.sourceDocId === draft.documentId);
      if (existing) {
        return prev.map((t) =>
          t.sourceDocId === draft.documentId ? { ...t, verificationState: 'verified' } : t
        );
      }
      return [
        {
          id: `evt-${Date.now()}`,
          memberId: draft.memberId,
          category: draft.documentType === 'lab_report' ? 'lab_report' : 'prescription',
          title: `${draft.documentTitle} verified`,
          date: draft.createdAt,
          clinicianOrSource: member?.fullName || 'Caregiver Upload',
          summary: updatedFields
            .filter((f) => f.category !== 'patient' && f.category !== 'date')
            .map((f) => `${f.label}: ${f.value}`)
            .slice(0, 2)
            .join(' · '),
          details: updatedFields.map((f) => `${f.label}: ${f.value}`),
          verificationState: 'verified',
          sourceDocId: draft.documentId,
          sourceTitle: draft.documentTitle,
        },
        ...prev,
      ];
    });

    setActiveReviewDraftId(null);
    appendAudit(`Confirmed and promoted "${draft.documentTitle}"`, member?.fullName || 'Family');
    notify(`Verified and saved updates to ${member?.fullName || 'family'}'s health record.`);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      notice: 'AURA Health Synthetic Demo Vault Export',
      members,
      medications,
      labs,
      documents,
      timeline,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aura-health-family-vault-demo.json';
    a.click();
    URL.revokeObjectURL(url);
    appendAudit('Exported family vault JSON', 'Rao Family Vault');
    notify('Synthetic family vault JSON downloaded.');
  };

  const handleResetDemoData = () => {
    setMembers(INITIAL_MEMBERS);
    setMedications(INITIAL_MEDICATIONS);
    setDocuments(INITIAL_DOCUMENTS);
    setLabs(INITIAL_LABS);
    setTimeline(INITIAL_TIMELINE);
    setDrafts(INITIAL_EXTRACTION_DRAFTS);
    setAuditLog(INITIAL_AUDIT_LOG);
    notify('Demo data restored to initial state.');
  };

  const currentMember = members.find((m) => m.id === selectedMemberId) || members[0];
  const viewingDoc = viewingDocId ? documents.find((d) => d.id === viewingDocId) || null : null;
  const activeReviewDraft = activeReviewDraftId
    ? drafts.find((d) => d.id === activeReviewDraftId) || null
    : null;

  const hasOverlayOpen =
    emergencyOpen || addRecordOpen || activeReviewDraft !== null || viewingDoc !== null;

  return (
    <>
      <div aria-hidden={hasOverlayOpen || undefined}>
        <Shell
          activeTab={activeTab}
          onNavigate={(tab) => {
            if (tab === 'ask') setAskPreset({});
            setActiveTab(tab);
          }}
          onOpenEmergency={() => openEmergency(null)}
          pendingCount={pendingDraftCount}
          toastMessage={toastMessage}
          onDismissToast={() => setToastMessage(null)}
          userEmail={user?.email || null}
          isDemoMode={isDemoMode}
          onSignOut={signOut}
          onOpenAuth={exitDemoMode}
        >
      {activeTab === 'home' && (
        <HomeView
          members={members}
          medications={medications}
          drafts={drafts}
          timeline={timeline}
          onSelectMember={handleSelectMember}
          onReviewDraft={(draftId) => setActiveReviewDraftId(draftId)}
          onOpenAsk={(q) => handleOpenAsk(q)}
          onOpenAddRecord={() => {
            setAddRecordMemberId(undefined);
            setAddRecordOpen(true);
          }}
          onOpenEmergency={() => openEmergency(null)}
          onOpenTimeline={() => setActiveTab('timeline')}
        />
      )}

      {activeTab === 'family' && (
        <FamilyView
          members={members}
          medications={medications}
          drafts={drafts}
          onSelectMember={handleSelectMember}
          onOpenEmergencyForMember={(id) => openEmergency(id)}
          onOpenDoctorBrief={(id) => {
            setSelectedMemberId(id);
            setActiveTab('doctor_brief');
          }}
        />
      )}

      {activeTab === 'member' && (
        <MemberProfileView
          member={currentMember}
          medications={medications}
          documents={documents}
          labs={labs}
          timeline={timeline}
          onBack={() => setActiveTab('family')}
          onOpenEmergency={(id) => openEmergency(id)}
          onAskAboutMember={(m) => handleOpenAsk(`What medicines does ${m.familyRoleLabel} take?`, m.id)}
          onAddRecordForMember={(id) => {
            setAddRecordMemberId(id);
            setAddRecordOpen(true);
          }}
          onOpenDoctorBrief={(id) => {
            setSelectedMemberId(id);
            setActiveTab('doctor_brief');
          }}
          onViewDocument={(docId) => setViewingDocId(docId)}
          onConfirmNoAllergies={handleConfirmNoAllergies}
        />
      )}

      {activeTab === 'timeline' && (
        <TimelineView
          members={members}
          timeline={timeline}
          onViewSourceDocument={(docId) => setViewingDocId(docId)}
        />
      )}

      {activeTab === 'medicines' && (
        <MedicinesView
          members={members}
          medications={medications}
          onConfirmMedication={handleConfirmMedication}
          onMarkHistorical={handleMarkHistorical}
          onViewSourceDocument={(docId) => setViewingDocId(docId)}
        />
      )}

      {activeTab === 'records' && (
        <RecordsView
          members={members}
          documents={documents}
          drafts={drafts}
          onOpenAddRecord={() => {
            setAddRecordMemberId(undefined);
            setAddRecordOpen(true);
          }}
          onViewDocument={(docId) => setViewingDocId(docId)}
          onReviewDraftByDocId={(docId) => {
            const found = drafts.find((d) => d.documentId === docId && d.status === 'pending_review');
            if (found) setActiveReviewDraftId(found.id);
          }}
        />
      )}

      {activeTab === 'ask' && (
        <AskAuraView
          members={members}
          medications={medications}
          documents={documents}
          labs={labs}
          timeline={timeline}
          initialQuestion={askPreset.question}
          preferredMemberId={askPreset.memberId}
          onViewSourceDocument={(docId) => setViewingDocId(docId)}
          onOpenEmergency={() => openEmergency(null)}
          onOpenDoctorBrief={(memberId) => {
            setSelectedMemberId(memberId);
            setActiveTab('doctor_brief');
          }}
        />
      )}

      {activeTab === 'doctor_brief' && (
        <DoctorBriefView
          members={members}
          initialMemberId={selectedMemberId}
          medications={medications}
          labs={labs}
          documents={documents}
          onBack={() => setActiveTab('member')}
          onViewSourceDocument={(docId) => setViewingDocId(docId)}
          onNotify={notify}
        />
      )}

      {activeTab === 'settings' && (
        <SettingsView
          members={members}
          auditLog={auditLog}
          userEmail={user?.email || null}
          isDemoMode={isDemoMode}
          onSignOut={signOut}
          onOpenAuth={exitDemoMode}
          onToggleEmergencyEnabled={(id) =>
            setMembers((prev) =>
              prev.map((m) => (m.id === id ? { ...m, emergencyEnabled: !m.emergencyEnabled } : m))
            )
          }
          onChangePermission={(id, role) =>
            setMembers((prev) =>
              prev.map((m) => (m.id === id ? { ...m, permissionRole: role } : m))
            )
          }
          onExportJson={handleExportJson}
          onResetDemoData={handleResetDemoData}
        />
      )}

        </Shell>
      </div>

      {/* Global High-Priority Emergency Mode Overlay */}
      <EmergencyModeOverlay
        isOpen={emergencyOpen}
        initialMemberId={emergencyInitialMemberId}
        members={members.filter((m) => m.emergencyEnabled)}
        medications={medications}
        onClose={() => setEmergencyOpen(false)}
        onViewFullHistory={(id) => {
          setSelectedMemberId(id);
          setActiveTab('member');
        }}
        onNotify={notify}
      />

      {/* Add Health Record Modal */}
      <AddRecordModal
        isOpen={addRecordOpen}
        initialMemberId={addRecordMemberId}
        members={members}
        onClose={() => setAddRecordOpen(false)}
        onExtractedReady={handleExtractedReady}
      />

      {/* AI Extraction Review Modal */}
      <ExtractionReviewModal
        draft={activeReviewDraft}
        member={
          activeReviewDraft
            ? members.find((m) => m.id === activeReviewDraft.memberId)
            : undefined
        }
        onClose={() => setActiveReviewDraftId(null)}
        onConfirmAndPromote={handleConfirmAndPromoteDraft}
      />

      {/* Source Document Preview Modal */}
      <SourceDocumentModal
        document={viewingDoc}
        member={viewingDoc ? members.find((m) => m.id === viewingDoc.memberId) : undefined}
        onClose={() => setViewingDocId(null)}
        onReviewExtraction={(docId) => {
          const found = drafts.find((d) => d.documentId === docId && d.status === 'pending_review');
          if (found) setActiveReviewDraftId(found.id);
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AuthenticatedApp />
    </AuthProvider>
  );
}

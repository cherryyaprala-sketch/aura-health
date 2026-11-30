import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  FileCheck,
  FileText,
  FileUp,
  HelpCircle,
  Info,
  Loader2,
  MessageSquarePlus,
  PenLine,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  X,
} from 'lucide-react';
import type { DocumentType, ExtractedField, FamilyMember } from '../types/aura';
import { Badge, Button } from '../components/ui';
import { useAuth } from '../features/auth/AuthContext';

interface AddRecordModalProps {
  isOpen: boolean;
  initialMemberId?: string;
  members: FamilyMember[];
  onClose: () => void;
  onExtractedReady: (payload: {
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
  }) => void;
}

type IntakeMode = 'scan' | 'upload' | 'tell' | 'manual';

interface UploadedBinaryFile {
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png';
  base64: string;
}

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export function AddRecordModal({
  isOpen,
  initialMemberId,
  members,
  onClose,
  onExtractedReady,
}: AddRecordModalProps) {
  const { token } = useAuth();
  const [mode, setMode] = useState<IntakeMode>('scan');
  const [memberId, setMemberId] = useState<string>(initialMemberId || members[0]?.id || 'mem-ramesh');
  const [docType, setDocType] = useState<DocumentType>('prescription');
  const [title, setTitle] = useState('');
  const [doctorOrLab, setDoctorOrLab] = useState('');
  const [date, setDate] = useState('2026-11-15');
  const [clinicalText, setClinicalText] = useState('');
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [selectedRawFile, setSelectedRawFile] = useState<File | null>(null);
  const [uploadedFileData, setUploadedFileData] = useState<UploadedBinaryFile | null>(null);
  const [isExtracting, setIsExtracting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMemberId(initialMemberId || members[0]?.id || 'mem-ramesh');
      setErrorMsg(null);
      setIsExtracting(false);
    }
  }, [isOpen, initialMemberId, members]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExtracting) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, isExtracting, onClose]);

  if (!isOpen) return null;

  const selectedMember = members.find((m) => m.id === memberId) || members[0];

  const loadSampleScan = () => {
    setDocType('prescription');
    setTitle('Follow-up Diabetes & BP Slip');
    setDoctorOrLab('Dr. S. Kulkarni · Koramangala Clinic');
    setDate('2026-11-15');
    setUploadedFileData(null);
    setSelectedFileName(null);
    setSelectedRawFile(null);
    setClinicalText(
      `Patient: ${selectedMember.fullName} | Date: 2026-11-15 | Doctor: Dr. S. Kulkarni | BP: 128/82 mmHg | Rx: Continue Metformin 500mg twice daily after meals. Added Vitamin B12 1500mcg once daily for 60 days.`
    );
    setErrorMsg(null);
  };

  const loadSamplePackagingScan = () => {
    setDocType('medicine_packaging');
    setTitle('Glycomet 500 SR Blister Pack');
    setDoctorOrLab('USV Private Limited (Manufacturer)');
    setDate('2026-11-18');
    setUploadedFileData(null);
    setSelectedFileName(null);
    setSelectedRawFile(null);
    setClinicalText(
      'Medicine Packaging: Glycomet 500 SR (Metformin Hydrochloride Prolonged-Release Tablets IP 500mg) | Strip of 10 Tablets | Mfr: USV Private Limited | B.No. G24190 | MFD. 09/2026 | EXP. 08/2029 | Store below 25°C.'
    );
    setErrorMsg(null);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_UPLOAD_BYTES) {
      setErrorMsg('Please choose a file smaller than 4 MB for browser upload.');
      return;
    }

    setSelectedFileName(file.name);
    setSelectedRawFile(file);
    setTitle(file.name.replace(/\.[^.]+$/, ''));
    setErrorMsg(null);

    if (file.type.startsWith('text/') || file.name.toLowerCase().endsWith('.txt')) {
      const content = await file.text();
      setUploadedFileData(null);
      setClinicalText(content.slice(0, 4000));
      return;
    }

    const validMime =
      file.type === 'application/pdf' || file.type === 'image/jpeg' || file.type === 'image/png'
        ? file.type
        : null;

    if (!validMime) {
      setUploadedFileData(null);
      setErrorMsg('Supported file types are PDF, JPG, PNG, and TXT.');
      return;
    }

    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const commaIdx = result.indexOf(',');
        resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
      };
      reader.onerror = () => reject(new Error('file_read_failed'));
      reader.readAsDataURL(file);
    });

    setUploadedFileData({ mimeType: validMime, base64 });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const textToAnalyze = clinicalText.trim();
    if (textToAnalyze.length < 4 && !uploadedFileData) {
      setErrorMsg('Please load a sample scan, upload a file, or enter clinical notes to begin extraction.');
      return;
    }

    setErrorMsg(null);
    setIsExtracting(true);

    let stagedDocumentId: string | undefined = undefined;
    let stagedStorageKey: string | undefined = undefined;

    try {
      // 1. Stage original file into private cloud bucket via presigned ticket if available
      if (selectedRawFile && uploadedFileData && token) {
        try {
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
          };

          const ticketRes = await fetch('/api/documents/upload-url', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              patientId: selectedMember.id,
              filename: selectedRawFile.name,
              mimeType: uploadedFileData.mimeType,
              sizeBytes: selectedRawFile.size,
              documentType: docType,
            }),
          });

          if (!ticketRes.ok) {
            const errJson = await ticketRes.json().catch(() => ({}));
            throw new Error(
              errJson?.error?.message || `Failed to create upload authorization ticket (HTTP ${ticketRes.status}).`
            );
          }

          const ticketJson = await ticketRes.json();
          const ticket = ticketJson?.data;
          if (!ticket?.uploadUrl) {
            throw new Error('Upload ticket did not include a valid storage upload URL.');
          }

          // Step 1A: Direct PUT upload to storage
          const uploadRes = await fetch(ticket.uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': uploadedFileData.mimeType },
            body: selectedRawFile,
          });

          if (!uploadRes.ok) {
            throw new Error(
              `Storage binary upload failed (HTTP ${uploadRes.status}). The file could not be transferred to storage.`
            );
          }

          // Step 1B: Atomic SQL-enforced upload confirmation
          const confirmRes = await fetch('/api/documents/confirm-upload', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              documentId: ticket.documentId,
              sizeBytes: selectedRawFile.size,
            }),
          });

          if (!confirmRes.ok) {
            const errJson = await confirmRes.json().catch(() => ({}));
            const errCode = errJson?.error?.code || 'CONFIRMATION_FAILED';
            const errMsg = errJson?.error?.message || 'Document upload confirmation failed on server.';
            throw new Error(`Upload confirmation failed [${errCode}]: ${errMsg}`);
          }

          stagedDocumentId = ticket.documentId;
          stagedStorageKey = ticket.storageKey;
        } catch (storageErr: any) {
          // Fail closed: Stop extraction and surface explicit user-facing error.
          // Never silently fall back to memory extraction when storage staging fails.
          // Preserves selectedRawFile and uploadedFileData in component state so the user can safely retry.
          setIsExtracting(false);
          setErrorMsg(storageErr.message || 'Document storage staging or confirmation failed.');
          return;
        }
      }

      // 2. Multimodal AI Extraction (Google GenAI cloud or Gemma 4 deterministic local fallback)
      const res = await fetch('/api/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawText: textToAnalyze || undefined,
          memberName: selectedMember.fullName,
          documentType: docType,
          fileData: uploadedFileData || undefined,
        }),
      });

      if (!res.ok) {
        throw new Error('Extraction service could not complete.');
      }

      const data = (await res.json()) as {
        fields: ExtractedField[];
        modelUsed: string;
      };

      onExtractedReady({
        memberId: selectedMember.id,
        title: title.trim() || `${selectedMember.familyRoleLabel}'s ${docType.replace('_', ' ')}`,
        documentType: docType,
        doctorOrLab: doctorOrLab.trim() || 'Caregiver Upload',
        date,
        rawText: textToAnalyze || `Uploaded file: ${selectedFileName || 'Medical Document'}`,
        fields: data.fields,
        modelUsed: data.modelUsed,
        documentId: stagedDocumentId,
        storageKey: stagedStorageKey,
      });
    } catch {
      setErrorMsg('Could not analyze the document right now. Please check your network and try again.');
      setIsExtracting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-record-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={() => {
          if (!isExtracting) onClose();
        }}
        aria-hidden="true"
      />

      {/* Modal Container */}
      <div className="relative z-10 w-full max-w-2xl rounded-t-3xl sm:rounded-3xl border border-[#E3DFD5] bg-white shadow-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E3DFD5] px-5 sm:px-6 py-4.5 bg-[#F8F7F4]/60">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="inline-flex items-center gap-1.5 rounded bg-[#E9F2F0] px-2 py-0.5 text-xs font-semibold text-[#0E4841]">
                <Sparkles className="h-3 w-3 text-[#176B61]" aria-hidden="true" />
                Intake &amp; Staging
              </span>
              <span className="text-xs text-[#667772]">· Staged Draft Mode</span>
            </div>
            <h2 id="add-record-title" className="font-['Plus_Jakarta_Sans'] text-xl font-bold tracking-tight text-[#1B2422]">
              Add Health Record
            </h2>
            <p className="text-xs sm:text-sm text-[#485652] mt-0.5">
              Extracted fields are placed in staging. They will never alter verified records without your confirmation.
            </p>
          </div>

          <button
            type="button"
            disabled={isExtracting}
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#E3DFD5] text-[#485652] hover:bg-[#F2EFEA] hover:text-[#1B2422] disabled:opacity-50 transition-colors"
            aria-label="Close modal"
          >
            <X className="h-4.5 w-4.5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 sm:px-6 py-5 space-y-5">
          {/* 4 Intake Mode Selector Tabs */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
              1. Choose Intake Method
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="group" aria-label="Record input method">
              {(
                [
                  { id: 'scan', label: 'Scan Slip', icon: Camera, desc: 'Camera or sample' },
                  { id: 'upload', label: 'Upload File', icon: FileUp, desc: 'PDF, JPG, PNG' },
                  { id: 'tell', label: 'Tell AURA', icon: MessageSquarePlus, desc: 'Describe visit' },
                  { id: 'manual', label: 'Manual Entry', icon: PenLine, desc: 'Type raw notes' },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                const active = mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMode(opt.id)}
                    className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-center transition-all select-none ${
                      active
                        ? 'border-[#176B61] bg-[#E9F2F0] text-[#0E4841] shadow-xs'
                        : 'border-[#E3DFD5] bg-[#F8F7F4] text-[#485652] hover:bg-[#F2EFEA] hover:text-[#1B2422]'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                    <span className="text-xs font-bold whitespace-nowrap">{opt.label}</span>
                    <span className="text-[10px] text-[#667772]">{opt.desc}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Member and Document Type Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="record-member" className="block text-xs font-semibold text-[#1B2422] mb-1.5 uppercase tracking-wider">
                Family Member
              </label>
              <select
                id="record-member"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 text-sm font-semibold text-[#1B2422] focus:outline-none focus:ring-2 focus:ring-[#176B61]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.familyRoleLabel}) · Blood: {m.bloodGroup}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="record-type" className="block text-xs font-semibold text-[#1B2422] mb-1.5 uppercase tracking-wider">
                Document Category
              </label>
              <select
                id="record-type"
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocumentType)}
                className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 text-sm font-semibold text-[#1B2422] focus:outline-none focus:ring-2 focus:ring-[#176B61]"
              >
                <option value="prescription">Prescription</option>
                <option value="medicine_packaging">Medicine / Medication Packaging (Blister, Box, Bottle)</option>
                <option value="lab_report">Lab / Diagnostic Report</option>
                <option value="visit_note">Doctor Visit Note</option>
                <option value="discharge_summary">Discharge Summary</option>
                <option value="manual_note">Caregiver Observation Note</option>
              </select>
            </div>
          </div>

          {/* Mode-Specific Intake Controls */}
          {mode === 'scan' && (
            <div className="rounded-2xl border border-[#E3DFD5] bg-[#F8F7F4] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-sm text-[#1B2422]">
                  <Camera className="h-4 w-4 text-[#176B61]" />
                  <span>Simulated Camera Scanner</span>
                </div>
                <p className="text-xs text-[#485652] max-w-md">
                  Load a pre-configured synthetic sample to test offline Gemma 4 extraction: prescription slip or medicine packaging (strip/box/bottle).
                </p>
              </div>
              <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadSampleScan}
                  className="whitespace-nowrap"
                >
                  Load Sample Rx Scan
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={loadSamplePackagingScan}
                  className="whitespace-nowrap border-[#176B61] text-[#0E4841] bg-[#E9F2F0]/50 hover:bg-[#E9F2F0]"
                >
                  Load Packaging Scan
                </Button>
              </div>
            </div>
          )}

          {docType === 'medicine_packaging' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-[#C2DFD9] bg-[#E9F2F0]/60 p-3 text-xs text-[#0E4841] leading-relaxed">
              <ShieldCheck className="h-4 w-4 text-[#176B61] shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong>Packaging Clinical Boundary:</strong> Packaging photography captures product brand, molecule, strength, batch number, manufacturer, and expiry date. Packaging never indicates patient prescription or dosage frequency; promoted items are staged to Needs Confirmation.
              </p>
            </div>
          )}

          {mode === 'upload' && (
            <div className="rounded-2xl border-2 border-dashed border-[#C9C4B7] bg-[#F8F7F4] p-5 text-center space-y-3">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#E9F2F0] text-[#176B61]">
                <UploadCloud className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <label htmlFor="file-upload" className="block text-sm font-bold text-[#1B2422] cursor-pointer hover:underline">
                  Choose a PDF, JPG, PNG, or TXT file
                </label>
                <p className="text-xs text-[#667772] mt-0.5">Maximum file size: 4 MB. Files are stored in private encrypted storage.</p>
              </div>
              <input
                id="file-upload"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.txt"
                onChange={handleFileChange}
                className="block w-full text-xs text-[#485652] file:mr-3 file:rounded-xl file:border-0 file:bg-[#176B61] file:px-4 file:py-2 file:text-xs file:font-semibold file:text-white hover:file:bg-[#11534B] cursor-pointer"
              />
              {selectedFileName && (
                <div className="inline-flex items-center gap-2 rounded-lg bg-[#E9F2F0] px-3 py-1 text-xs font-semibold text-[#0E4841] border border-[#C2DFD9]">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Selected: {selectedFileName}</span>
                </div>
              )}
            </div>
          )}

          {/* Title, Date & Doctor Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label htmlFor="record-title" className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
                Document Title
              </label>
              <input
                id="record-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dr. Kulkarni Follow-up Prescription"
                className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 text-sm font-medium text-[#1B2422] placeholder:text-[#667772]/70 focus:outline-none focus:ring-2 focus:ring-[#176B61]"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="record-date" className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
                Record Date
              </label>
              <input
                id="record-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3 text-sm font-mono text-[#1B2422] focus:outline-none focus:ring-2 focus:ring-[#176B61]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="record-doctor" className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
              Doctor or Clinic / Diagnostic Center
            </label>
            <input
              id="record-doctor"
              type="text"
              value={doctorOrLab}
              onChange={(e) => setDoctorOrLab(e.target.value)}
              placeholder="e.g. Dr. S. Kulkarni · Apollo Hospital"
              className="w-full min-h-[44px] rounded-xl border border-[#C9C4B7] bg-white px-3.5 text-sm font-medium text-[#1B2422] placeholder:text-[#667772]/70 focus:outline-none focus:ring-2 focus:ring-[#176B61]"
            />
          </div>

          {/* Text Area for Clinical Text */}
          <div className="space-y-1">
            <label htmlFor="record-text" className="block text-xs font-semibold text-[#1B2422] uppercase tracking-wider">
              {mode === 'tell'
                ? 'Describe visit notes, instructions, or observed symptoms'
                : 'Prescription Excerpt or Report Findings'}
            </label>
            <textarea
              id="record-text"
              rows={4}
              value={clinicalText}
              onChange={(e) => setClinicalText(e.target.value)}
              placeholder={
                mode === 'tell'
                  ? 'Dad visited the cardiologist today. Doctor said blood pressure is 130/80 and increased Telmisartan to 40mg...'
                  : 'Paste prescription items, dosage lines, lab values, or physician recommendations...'
              }
              className="w-full rounded-xl border border-[#C9C4B7] bg-white p-3.5 text-sm text-[#1B2422] placeholder:text-[#667772]/70 focus:outline-none focus:ring-2 focus:ring-[#176B61] leading-relaxed"
            />
          </div>

          {/* Error message */}
          {errorMsg && (
            <div role="alert" className="flex items-center gap-2 rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3 text-xs font-semibold text-[#991B1B]">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#B91C1C]" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Safety Staging Notice */}
          <div className="flex items-start gap-2.5 rounded-xl border border-[#E3DFD5] bg-[#F8F7F4] p-3 text-xs text-[#485652] leading-relaxed">
            <ShieldCheck className="h-4 w-4 text-[#176B61] shrink-0 mt-0.5" aria-hidden="true" />
            <p>
              AURA Health enforces a strict clinical safety gate: AI-extracted medications or conditions remain in staging until you confirm them in the next step.
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-3 border-t border-[#E3DFD5] pt-4">
            <Button
              variant="secondary"
              size="md"
              disabled={isExtracting}
              onClick={onClose}
            >
              Cancel
            </Button>

            <Button
              variant="primary"
              size="md"
              type="submit"
              disabled={isExtracting}
              loading={isExtracting}
              icon={<Sparkles className="h-4 w-4" />}
            >
              {isExtracting ? 'Extracting Candidate Fields...' : 'Extract & Review Fields'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

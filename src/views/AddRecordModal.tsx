import React, { useEffect, useState } from 'react';
import {
  Camera,
  FileUp,
  Loader2,
  MessageSquarePlus,
  PenLine,
  X,
} from 'lucide-react';
import type { DocumentType, ExtractedField, FamilyMember } from '../types/aura';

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
      setErrorMsg('Please load a sample scan, upload a PDF/image file, or enter clinical details first.');
      return;
    }

    setErrorMsg(null);
    setIsExtracting(true);

    let stagedDocumentId: string | undefined = undefined;
    let stagedStorageKey: string | undefined = undefined;

    try {
      // 1. If file binary is present, stage into private health storage via presigned ticket
      if (selectedRawFile && uploadedFileData) {
        try {
          const ticketRes = await fetch('/api/documents/upload-url', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              patientId: selectedMember.id,
              filename: selectedRawFile.name,
              mimeType: uploadedFileData.mimeType,
              sizeBytes: selectedRawFile.size,
              documentType: docType,
            }),
          });

          if (ticketRes.ok) {
            const ticketJson = await ticketRes.json();
            const ticket = ticketJson?.data;
            if (ticket?.uploadUrl) {
              await fetch(ticket.uploadUrl, {
                method: 'PUT',
                headers: { 'Content-Type': uploadedFileData.mimeType },
                body: selectedRawFile,
              });

              await fetch('/api/documents/confirm-upload', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  documentId: ticket.documentId,
                  sizeBytes: selectedRawFile.size,
                }),
              });

              stagedDocumentId = ticket.documentId;
              stagedStorageKey = ticket.storageKey;
            }
          }
        } catch {
          // Gracefully continue to AI extraction if storage staging is offline
        }
      }

      // 2. Multimodal AI Extraction (Cloud Google GenAI or local Gemma 4)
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
        throw new Error('Extraction request could not complete.');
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
      setErrorMsg('Could not analyze the document right now. Please try again.');
      setIsExtracting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-record-title"
    >
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl border border-[#E2E0D8] bg-white shadow-xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between gap-4 border-b border-[#E2E0D8] px-5 py-4">
          <div>
            <h2 id="add-record-title" className="text-xl font-bold text-[#1E2725]">
              Add Health Record
            </h2>
            <p className="text-sm text-[#52605C]">
              Extracted items always go to review before changing verified profiles.
            </p>
          </div>
          <button
            type="button"
            disabled={isExtracting}
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E2E0D8] text-[#52605C] hover:text-[#1E2725] disabled:opacity-50"
            aria-label="Close Add Health Record"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-5 space-y-5">
          {/* 4 Entry Mode Buttons */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5" role="group" aria-label="Record input method">
            {(
              [
                { id: 'scan', label: 'Scan document', icon: Camera },
                { id: 'upload', label: 'Upload file', icon: FileUp },
                { id: 'tell', label: 'Tell AURA', icon: MessageSquarePlus },
                { id: 'manual', label: 'Enter manually', icon: PenLine },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = mode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`flex min-h-[56px] flex-col items-center justify-center gap-1 rounded-xl border p-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-[#176B61] bg-[#E8F2F0] text-[#0F4B44]'
                      : 'border-[#E2E0D8] bg-[#F7F7F4] text-[#52605C] hover:text-[#1E2725]'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="whitespace-nowrap">{opt.label}</span>
                </button>
              );
            })}
          </div>

          {/* Member & Document Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="record-member" className="block text-sm font-semibold text-[#1E2725] mb-1">
                Family Member
              </label>
              <select
                id="record-member"
                value={memberId}
                onChange={(e) => setMemberId(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#C9C6BC] bg-white px-3 text-sm text-[#1E2725]"
              >
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName} ({m.familyRoleLabel})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="record-type" className="block text-sm font-semibold text-[#1E2725] mb-1">
                Record Type
              </label>
              <select
                id="record-type"
                value={docType}
                onChange={(e) => setDocType(e.target.value as DocumentType)}
                className="w-full min-h-[44px] rounded-xl border border-[#C9C6BC] bg-white px-3 text-sm text-[#1E2725]"
              >
                <option value="prescription">Prescription</option>
                <option value="lab_report">Lab Report</option>
                <option value="visit_note">Doctor Visit Note</option>
                <option value="discharge_summary">Discharge Summary</option>
                <option value="manual_note">Caregiver Note</option>
              </select>
            </div>
          </div>

          {/* Mode-Specific Controls */}
          {mode === 'scan' && (
            <div className="rounded-xl border border-[#E2E0D8] bg-[#F7F7F4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-[#1E2725]">Simulated Camera Scan</p>
                <p className="text-xs text-[#52605C]">
                  Load a synthetic prescription slip to test local Gemma 4 extraction (no API keys).
                </p>
              </div>
              <button
                type="button"
                onClick={loadSampleScan}
                className="min-h-[40px] rounded-xl border border-[#176B61] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#176B61] hover:bg-[#E8F2F0] whitespace-nowrap shrink-0"
              >
                Load Sample Rx Scan
              </button>
            </div>
          )}

          {mode === 'upload' && (
            <div className="rounded-xl border border-dashed border-[#C9C6BC] bg-[#F7F7F4] p-4">
              <label htmlFor="file-upload" className="block text-sm font-semibold text-[#1E2725] mb-1.5">
                Choose PDF, JPG, PNG, or TXT report
              </label>
              <input
                id="file-upload"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.txt"
                onChange={handleFileChange}
                className="block w-full text-sm text-[#52605C] file:mr-3 file:rounded-lg file:border-0 file:bg-[#176B61] file:px-3.5 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-[#12564E]"
              />
              {selectedFileName && (
                <p className="mt-2 text-xs font-medium text-[#176B61]">Selected: {selectedFileName}</p>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="record-title" className="block text-sm font-semibold text-[#1E2725] mb-1">
                Document Title
              </label>
              <input
                id="record-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Dr. Kulkarni Follow-up Prescription"
                className="w-full min-h-[44px] rounded-xl border border-[#C9C6BC] bg-white px-3 text-sm text-[#1E2725]"
              />
            </div>

            <div>
              <label htmlFor="record-date" className="block text-sm font-semibold text-[#1E2725] mb-1">
                Date
              </label>
              <input
                id="record-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-[#C9C6BC] bg-white px-3 text-sm text-[#1E2725] tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="record-text" className="block text-sm font-semibold text-[#1E2725] mb-1">
              {mode === 'tell'
                ? 'Tell AURA what happened (e.g. doctor visit, new medicine, or reading)'
                : 'Prescription / Report Text or Notes'}
            </label>
            <textarea
              id="record-text"
              rows={4}
              value={clinicalText}
              onChange={(e) => setClinicalText(e.target.value)}
              placeholder="Paste prescription details, lab values, or describe what the doctor told you..."
              className="w-full rounded-xl border border-[#C9C6BC] bg-white p-3 text-[15px] text-[#1E2725]"
            />
          </div>

          {errorMsg && (
            <p role="alert" className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-2.5 text-sm font-medium text-[#991B1B]">
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 border-t border-[#E2E0D8] pt-4">
            <button
              type="button"
              disabled={isExtracting}
              onClick={onClose}
              className="min-h-[44px] rounded-xl border border-[#E2E0D8] bg-white px-4 py-2 text-sm font-medium text-[#1E2725] hover:bg-[#F0EFEA]"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isExtracting}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#176B61] px-5 py-2 text-sm font-semibold text-white hover:bg-[#12564E] disabled:opacity-70"
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Extracting for Review...</span>
                </>
              ) : (
                <span>Extract & Review Fields</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

import React, { useEffect, useState } from 'react';
import { ExternalLink, FileText, Loader2, X } from 'lucide-react';
import type { HealthDocument, FamilyMember } from '../types/aura';
import { StatusLabel } from './StatusLabel';
import { useAuth } from '../features/auth/AuthContext';

interface SourceDocumentModalProps {
  document: HealthDocument | null;
  member?: FamilyMember;
  onClose: () => void;
  onReviewExtraction?: (docId: string) => void;
}

export function SourceDocumentModal({
  document,
  member,
  onClose,
  onReviewExtraction,
}: SourceDocumentModalProps) {
  const { token } = useAuth();
  const [downloadLoading, setDownloadLoading] = useState(false);

  useEffect(() => {
    if (!document) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [document, onClose]);

  if (!document) return null;

  const handleOpenOriginalFile = async () => {
    if (!document.storageKey) return;
    setDownloadLoading(true);
    try {
      const params = new URLSearchParams();
      if (document.id) params.set('documentId', document.id);
      if (document.storageKey) params.set('storageKey', document.storageKey);

      const headers: Record<string, string> = {};
      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const res = await fetch(`/api/documents/signed-url?${params.toString()}`, { headers });
      if (res.ok) {
        const json = await res.json();
        if (json?.data?.signedUrl) {
          window.open(json.data.signedUrl, '_blank', 'noopener,noreferrer');
        }
      }
    } finally {
      setDownloadLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-doc-title"
    >
      <div className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl border border-[#E3DFD5] bg-white shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 border-b border-[#E3DFD5] px-5 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <StatusLabel state={document.status} />
              <span className="text-xs text-[#667672] tabular-nums">{document.date}</span>
            </div>
            <h2 id="source-doc-title" className="text-lg font-bold text-[#1B2422]">
              {document.title}
            </h2>
            <p className="text-sm text-[#485652] mt-0.5">
              {member ? `${member.fullName} (${member.familyRoleLabel})` : 'Family Member'} · {document.doctorOrLab}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#E3DFD5] text-[#485652] hover:text-[#1B2422] hover:bg-[#F3F1EC] transition-colors shrink-0"
            aria-label="Close source preview"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-5 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-[#1B2422] mb-1.5">Summary</h3>
            <p className="text-[16px] text-[#1B2422] leading-relaxed">{document.summary}</p>
          </div>

          <div className="rounded-xl border border-[#E3DFD5] bg-[#FBFBF9] p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#485652]">
                <FileText className="h-4 w-4 text-[#176B61]" aria-hidden="true" />
                Original Document Excerpt (Synthetic Record)
              </span>
              <span className="font-mono text-xs text-[#667672]">{document.id}</span>
            </div>
            <p className="font-mono text-sm leading-relaxed text-[#1B2422] whitespace-pre-wrap">
              {document.rawExcerpt}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[#E3DFD5] px-5 py-4 bg-[#FBFBF9] rounded-b-2xl">
          {document.storageKey && (
            <button
              type="button"
              disabled={downloadLoading}
              onClick={handleOpenOriginalFile}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#176B61] bg-[#E8F2F0] px-4 py-2 text-sm font-semibold text-[#0F4B44] hover:bg-[#d5e7e4] whitespace-nowrap disabled:opacity-50 transition-colors"
            >
              {downloadLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ExternalLink className="h-4 w-4" />
              )}
              <span>View Staged Document</span>
            </button>
          )}
          {document.status === 'needs_confirmation' && onReviewExtraction && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onReviewExtraction(document.id);
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#176B61] px-4 py-2 text-sm font-semibold text-white hover:bg-[#12564E] shadow-xs whitespace-nowrap transition-colors"
            >
              Review Extracted Fields
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#E3DFD5] bg-white px-4 py-2 text-sm font-medium text-[#1B2422] hover:bg-[#F3F1EC] whitespace-nowrap transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

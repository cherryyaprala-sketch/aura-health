import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  HelpCircle,
  History,
} from 'lucide-react';
import type { VerificationState } from '../types/aura';
import { verificationLabel } from '../lib/clinicalSafety';

interface StatusLabelProps {
  state: VerificationState;
  compact?: boolean;
}

export function StatusLabel({ state, compact = false }: StatusLabelProps) {
  const label = verificationLabel(state);

  if (state === 'verified') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#C2DFD9] bg-[#E9F2F0] px-2 py-0.5 text-xs font-semibold text-[#0E4841] whitespace-nowrap shrink-0">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#176B61]" aria-hidden="true" />
        <span>{compact ? 'Verified' : label}</span>
      </span>
    );
  }

  if (state === 'needs_confirmation' || state === 'outdated') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-xs font-semibold text-[#92400E] whitespace-nowrap shrink-0">
        {state === 'outdated' ? (
          <History className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
        ) : (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#B45309]" aria-hidden="true" />
        )}
        <span>{label}</span>
      </span>
    );
  }

  if (state === 'from_record') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E3DFD5] bg-[#F2EFEA] px-2 py-0.5 text-xs font-medium text-[#374151] whitespace-nowrap shrink-0">
        <FileText className="h-3.5 w-3.5 shrink-0 text-[#485652]" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  if (state === 'unknown') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E3DFD5] bg-[#F2EFEA] px-2 py-0.5 text-xs font-medium text-[#485652] whitespace-nowrap shrink-0">
        <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[#667772]" aria-hidden="true" />
        <span>{label}</span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E3DFD5] bg-[#F2EFEA] px-2 py-0.5 text-xs font-medium text-[#667772] whitespace-nowrap shrink-0">
      <Clock className="h-3.5 w-3.5 shrink-0 text-[#667772]" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

interface EditorialIllustrationProps {
  src: string;
  alt: string;
  className?: string;
}

export function EditorialIllustration({ src, alt, className = '' }: EditorialIllustrationProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center rounded-xl border border-[#E3DFD5] bg-[#F2EFEA] p-6 text-center text-[#485652] ${className}`}
        role="img"
        aria-label={alt}
      >
        <HelpCircle className="h-7 w-7 text-[#176B61] mb-2" aria-hidden="true" />
        <p className="text-sm font-medium text-[#1B2422]">{alt}</p>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`block w-full h-full object-cover transition-opacity duration-300 ${className}`}
    />
  );
}

import React from 'react';

export type BadgeVariant =
  | 'neutral'
  | 'teal'
  | 'amber'
  | 'emergency'
  | 'outline'
  | 'pill';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
  icon?: React.ReactNode;
}

export function Badge({
  children,
  variant = 'neutral',
  icon,
  className = '',
  ...props
}: BadgeProps) {
  const variantClasses: Record<BadgeVariant, string> = {
    neutral: 'border border-[#E3DFD5] bg-[#F2EFEA] text-[#374151]',
    teal: 'border border-[#C2DFD9] bg-[#E9F2F0] text-[#0E4841]',
    amber: 'border border-[#FDE68A] bg-[#FEF3C7] text-[#92400E]',
    emergency: 'border border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]',
    outline: 'border border-[#C9C4B7] bg-transparent text-[#1B2422]',
    pill: 'border border-[#E3DFD5] bg-white text-[#485652] shadow-xs',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap shrink-0 ${variantClasses[variant]} ${className}`.trim()}
      {...props}
    >
      {icon && <span className="shrink-0" aria-hidden="true">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  icon?: React.ReactNode;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, hint, error, icon, id, className = '', ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className="block text-xs font-semibold text-[#1B2422] tracking-wide"
          >
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5 text-[#667772]">
              {icon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            className={`w-full min-h-[44px] rounded-xl border bg-white px-3.5 py-2 text-sm text-[#1B2422] placeholder:text-[#667772]/70 transition-colors focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#176B61] disabled:bg-[#F2EFEA] disabled:text-[#667772] ${
              icon ? 'pl-10' : ''
            } ${
              error
                ? 'border-[#B91C1C] focus:ring-[#B91C1C]'
                : 'border-[#C9C4B7] hover:border-[#176B61]'
            } ${className}`.trim()}
            {...props}
          />
        </div>
        {error ? (
          <p role="alert" className="text-xs font-medium text-[#991B1B]">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-[#485652]">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';

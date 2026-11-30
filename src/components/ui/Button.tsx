import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'soft'
  | 'outline'
  | 'emergency'
  | 'emergencySoft'
  | 'ghost'
  | 'link';

export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
  iconPosition?: 'left' | 'right';
  fullWidth?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      children,
      variant = 'primary',
      size = 'md',
      loading = false,
      disabled = false,
      icon,
      iconPosition = 'left',
      fullWidth = false,
      className = '',
      type = 'button',
      ...props
    },
    ref
  ) => {
    const baseClasses =
      'inline-flex items-center justify-center font-semibold transition-all duration-150 select-none whitespace-nowrap active:scale-[0.99] disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2';

    const sizeClasses: Record<ButtonSize, string> = {
      sm: 'min-h-[36px] px-3 py-1.5 text-xs rounded-lg gap-1.5',
      md: 'min-h-[44px] px-4 py-2 text-sm rounded-xl gap-2',
      lg: 'min-h-[48px] px-5 py-2.5 text-[15px] rounded-xl gap-2.5',
    };

    const variantClasses: Record<ButtonVariant, string> = {
      primary:
        'bg-[#176B61] text-white hover:bg-[#11534B] shadow-xs focus-visible:outline-[#176B61]',
      secondary:
        'border border-[#E3DFD5] bg-white text-[#1B2422] hover:bg-[#F2EFEA] hover:border-[#C9C4B7] shadow-xs focus-visible:outline-[#176B61]',
      soft: 'bg-[#E9F2F0] text-[#0E4841] hover:bg-[#d8ece8] border border-transparent focus-visible:outline-[#176B61]',
      outline:
        'border border-[#176B61] bg-transparent text-[#176B61] hover:bg-[#E9F2F0] focus-visible:outline-[#176B61]',
      emergency:
        'bg-[#B91C1C] text-white hover:bg-[#991B1B] shadow-xs focus-visible:outline-[#B91C1C]',
      emergencySoft:
        'border border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B] hover:bg-[#fee2e2] focus-visible:outline-[#B91C1C]',
      ghost:
        'text-[#485652] hover:text-[#1B2422] hover:bg-[#F2EFEA] focus-visible:outline-[#176B61]',
      link: 'text-[#176B61] hover:underline p-0 min-h-0 bg-transparent font-medium focus-visible:outline-[#176B61]',
    };

    const widthClass = fullWidth ? 'w-full' : '';

    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={`${baseClasses} ${sizeClasses[size]} ${variantClasses[variant]} ${widthClass} ${className}`.trim()}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            <span>{children}</span>
          </>
        ) : (
          <>
            {icon && iconPosition === 'left' && (
              <span className="shrink-0" aria-hidden="true">
                {icon}
              </span>
            )}
            <span>{children}</span>
            {icon && iconPosition === 'right' && (
              <span className="shrink-0" aria-hidden="true">
                {icon}
              </span>
            )}
          </>
        )}
      </button>
    );
  }
);

Button.displayName = 'Button';

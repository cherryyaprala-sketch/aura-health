import React from 'react';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'muted' | 'interactive' | 'alert';
}

export function Card({
  children,
  variant = 'default',
  className = '',
  ...props
}: CardProps) {
  const variantClasses = {
    default: 'border-[#E3DFD5] bg-white shadow-xs',
    muted: 'border-[#E3DFD5] bg-[#F8F7F4]',
    interactive:
      'border-[#E3DFD5] bg-white shadow-xs hover:border-[#176B61] hover:shadow-sm cursor-pointer transition-all duration-150',
    alert: 'border-[#FCA5A5] bg-[#FEF2F2]',
  };

  return (
    <div
      className={`rounded-2xl border ${variantClasses[variant]} overflow-hidden ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  children,
  className = '',
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`p-5 sm:p-6 pb-3 ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({
  children,
  as: Component = 'h3',
  className = '',
  ...props
}: React.HTMLAttributes<HTMLHeadingElement> & { as?: 'h1' | 'h2' | 'h3' | 'h4' }) {
  return (
    <Component
      className={`font-['Plus_Jakarta_Sans'] font-bold text-[#1B2422] text-lg sm:text-xl tracking-tight ${className}`.trim()}
      {...props}
    >
      {children}
    </Component>
  );
}

export function CardDescription({
  children,
  className = '',
  ...props
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p className={`text-sm text-[#485652] mt-1 leading-relaxed ${className}`.trim()} {...props}>
      {children}
    </p>
  );
}

export function CardContent({
  children,
  className = '',
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={`p-5 sm:p-6 pt-0 ${className}`.trim()} {...props}>
      {children}
    </div>
  );
}

export function CardFooter({
  children,
  className = '',
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`border-t border-[#E3DFD5] bg-[#F8F7F4]/60 px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 text-sm ${className}`.trim()}
      {...props}
    >
      {children}
    </div>
  );
}

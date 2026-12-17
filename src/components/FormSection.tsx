import type { ReactNode } from 'react';

interface FormSectionProps {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

export function FormSection({
  title,
  description,
  children,
  className,
}: FormSectionProps) {
  return (
    <fieldset className={`space-y-4 ${className || ''}`}>
      <legend className="label">{title}</legend>
      {description && <p className="text-xs text-zinc-500">{description}</p>}
      <div className="space-y-4 sm:space-y-5">{children}</div>
    </fieldset>
  );
}

interface FormGridProps {
  children: ReactNode;
  cols?: 1 | 2 | 3 | 4;
  className?: string;
  gap?: number;
}

export function FormGrid({ children, cols = 2, className, gap = 4 }: FormGridProps) {
  const gridCols = {
    1: 'grid-cols-1',
    2: 'grid-cols-1 sm:grid-cols-2',
    3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
    4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
  };

  const gapClasses = {
    1: 'gap-1',
    2: 'gap-2',
    3: 'gap-3',
    4: 'gap-4',
    6: 'gap-6',
  };

  return (
    <div className={`grid ${gridCols[cols]} ${gapClasses[gap as keyof typeof gapClasses] || 'gap-4'} ${className || ''}`}>
      {children}
    </div>
  );
}

interface FormActionsProps {
  children: ReactNode;
  className?: string;
  fullWidth?: boolean;
}

export function FormActions({ children, className, fullWidth = false }: FormActionsProps) {
  return (
    <div
      className={`flex items-center justify-end gap-2 sm:gap-3 pt-4 sm:pt-6 border-t border-zinc-800/50 ${fullWidth ? 'flex-col sm:flex-row items-stretch sm:items-center' : ''} ${className || ''}`}
    >
      {children}
    </div>
  );
}

// Export types for convenience
export type { FormSectionProps, FormGridProps, FormActionsProps };
import { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export const labelClass = 'block text-[13px] font-medium text-ink-2 mb-1.5';

interface FieldProps {
  label?: ReactNode;
  required?: boolean;
  hint?: ReactNode;     // helper text under the control
  error?: ReactNode;    // replaces hint, shown in red
  action?: ReactNode;   // small link/button aligned right of the label
  htmlFor?: string;
  className?: string;
  children: ReactNode;
}

/** Label + control + hint/error. Wrap every form control in this. */
export default function Field({ label, required, hint, error, action, htmlFor, className, children }: FieldProps) {
  return (
    <div className={className}>
      {(label || action) && (
        <div className="flex items-center justify-between gap-2">
          {label && (
            <label htmlFor={htmlFor} className={labelClass}>
              {label}
              {required && <span className="text-danger ml-0.5">*</span>}
            </label>
          )}
          {action && <div className="mb-1.5 text-xs">{action}</div>}
        </div>
      )}
      {children}
      {error ? (
        <p className="mt-1.5 text-xs font-medium text-danger tf-fade-in">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

/** Responsive grid for form fields. */
export function FormGrid({ cols = 2, className, children }: { cols?: 1 | 2 | 3 | 4; className?: string; children: ReactNode }) {
  const c = { 1: 'grid-cols-1', 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-2 lg:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' }[cols];
  return <div className={cn('grid grid-cols-1 gap-4', c, className)}>{children}</div>;
}

/** Titled group of fields inside a form. */
export function FormSection({ title, description, children, className }: { title: ReactNode; description?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-4', className)}>
      <div>
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {description && <p className="text-xs text-muted mt-0.5">{description}</p>}
      </div>
      {children}
    </section>
  );
}

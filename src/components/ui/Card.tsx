import { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/utils';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const PAD = { none: '', sm: 'p-4', md: 'p-5', lg: 'p-6' };

/** White rounded panel. Everything on a page sits in one of these. */
export default function Card({ padding = 'md', className, children, ...rest }: CardProps) {
  return (
    <div className={cn('bg-surface rounded-2xl border border-line shadow-card', PAD[padding], className)} {...rest}>
      {children}
    </div>
  );
}

interface CardHeaderProps {
  title: ReactNode;
  description?: ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  actions?: ReactNode;
  className?: string;
  /** draw a divider and pad like a section header (use with <Card padding="none">) */
  bordered?: boolean;
}

/** Title row for a card: title, optional description/icon, actions on the right. */
export function CardHeader({ title, description, icon: Icon, actions, className, bordered }: CardHeaderProps) {
  return (
    <div className={cn('flex items-start justify-between gap-3 flex-wrap', bordered ? 'px-5 py-4 border-b border-line-soft' : 'mb-4', className)}>
      <div className="flex items-start gap-3 min-w-0">
        {Icon && (
          <span className="w-9 h-9 rounded-lg bg-primary-soft text-primary flex items-center justify-center shrink-0">
            <Icon className="w-[18px] h-[18px]" />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold text-ink leading-snug">{title}</h2>
          {description && <p className="text-[13px] text-muted mt-0.5">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

/** Grey footer strip at the bottom of a padding="none" card. */
export function CardFooter({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('px-5 py-3 border-t border-line-soft bg-soft rounded-b-2xl flex items-center justify-end gap-2', className)}>{children}</div>;
}

/** Label / value pair for detail views. */
export function DescItem({ label, value, className }: { label: ReactNode; value: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm font-medium text-ink mt-0.5 break-words">{value ?? '—'}</dd>
    </div>
  );
}

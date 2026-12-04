import { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

type IconType = React.ComponentType<{ className?: string }>;

/** "Nothing here yet" block for empty lists and unselected panels. */
export function EmptyState({ icon: Icon, title, description, action, className, compact }: {
  icon?: IconType;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center tf-fade-in', compact ? 'py-8' : 'py-14', className)}>
      {Icon && (
        <span className="w-12 h-12 rounded-2xl bg-subtle text-faint flex items-center justify-center mb-3">
          <Icon className="w-6 h-6" />
        </span>
      )}
      <p className="text-sm font-semibold text-ink">{title}</p>
      {description && <p className="text-[13px] text-muted mt-1 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Grey shimmering placeholder. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('rounded-lg bg-subtle animate-pulse', className)} />;
}

/** N stacked skeleton rows — the default loading state for lists/tables. */
export function SkeletonRows({ rows = 5, className, rowClassName = 'h-12' }: { rows?: number; className?: string; rowClassName?: string }) {
  return (
    <div className={cn('space-y-2', className)}>
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className={rowClassName} />)}
    </div>
  );
}

/** Centered spinner. */
export function Spinner({ className }: { className?: string }) {
  return <div className={cn('w-6 h-6 border-2 border-primary/20 border-t-primary rounded-full animate-spin', className)} />;
}

/**
 * Thin animated line pinned to the top of the nearest `relative` parent. Use while data is
 * refetching behind content that is already on screen (revisiting a tab, changing filters),
 * instead of swapping the content back to skeletons.
 */
export function RefreshBar({ active, className }: { active: boolean; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute top-0 inset-x-0 h-0.5 overflow-hidden z-20 rounded-t-[inherit] transition-opacity duration-200',
        active ? 'opacity-100' : 'opacity-0',
        className,
      )}
    >
      <div className="h-full w-1/3 bg-primary tf-progress" />
    </div>
  );
}

const ALERT = {
  info: { cls: 'bg-info-soft border-info-line text-info', icon: Info },
  success: { cls: 'bg-success-soft border-success-line text-success', icon: CheckCircle2 },
  warning: { cls: 'bg-warning-soft border-warning-line text-warning', icon: AlertTriangle },
  danger: { cls: 'bg-danger-soft border-danger-line text-danger', icon: XCircle },
};

/** Inline message box (warnings, errors, notes). */
export function Alert({ tone = 'info', title, children, action, className }: {
  tone?: keyof typeof ALERT;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const { cls, icon: Icon } = ALERT[tone];
  return (
    <div className={cn('flex items-start gap-3 rounded-xl border px-4 py-3 text-[13px] tf-fade-in', cls, className)}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="flex-1 min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn('text-ink-2', !!title && 'mt-0.5')}>{children}</div>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

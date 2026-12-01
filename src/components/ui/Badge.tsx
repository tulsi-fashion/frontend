import { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export type Tone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info';

const TONE: Record<Tone, string> = {
  neutral: 'bg-subtle text-ink-2 ring-line',
  primary: 'bg-primary-soft text-primary ring-primary-line',
  success: 'bg-success-soft text-success ring-success-line',
  warning: 'bg-warning-soft text-warning ring-warning-line',
  danger: 'bg-danger-soft text-danger ring-danger-line',
  info: 'bg-info-soft text-info ring-info-line',
};

const DOT: Record<Tone, string> = {
  neutral: 'bg-faint', primary: 'bg-primary', success: 'bg-success', warning: 'bg-warning', danger: 'bg-danger', info: 'bg-info',
};

interface BadgeProps {
  tone?: Tone;
  dot?: boolean;
  size?: 'sm' | 'md';
  icon?: React.ComponentType<{ className?: string }>;
  className?: string;
  children: ReactNode;
}

/** Small status pill. Pick a tone by meaning, not by looks. */
export default function Badge({ tone = 'neutral', dot, size = 'sm', icon: Icon, className, children }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium ring-1 ring-inset whitespace-nowrap',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-[13px]',
        TONE[tone],
        className,
      )}
    >
      {dot && <span className={cn('w-1.5 h-1.5 rounded-full', DOT[tone])} />}
      {Icon && <Icon className="w-3 h-3" />}
      {children}
    </span>
  );
}

const STATUS: Record<string, { tone: Tone; label: string }> = {
  paid: { tone: 'success', label: 'Paid' },
  partial: { tone: 'warning', label: 'Partial' },
  unpaid: { tone: 'danger', label: 'Unpaid' },
  pending: { tone: 'warning', label: 'Pending' },
  due: { tone: 'danger', label: 'Due' },
  overdue: { tone: 'danger', label: 'Overdue' },
  open: { tone: 'danger', label: 'Open' },
  settled: { tone: 'success', label: 'Settled' },
  clear: { tone: 'success', label: 'Clear' },
  cancelled: { tone: 'neutral', label: 'Cancelled' },
  returned: { tone: 'info', label: 'Returned' },
  active: { tone: 'success', label: 'Active' },
  inactive: { tone: 'neutral', label: 'Inactive' },
  deleted: { tone: 'danger', label: 'Deleted' },
  in_stock: { tone: 'success', label: 'In stock' },
  low_stock: { tone: 'warning', label: 'Low stock' },
  out_of_stock: { tone: 'danger', label: 'Out of stock' },
  ready: { tone: 'success', label: 'Ready' },
  delivered: { tone: 'primary', label: 'Delivered' },
  in_progress: { tone: 'info', label: 'In progress' },
};

/** Consistent badge for payment / stock / record status strings. */
export function StatusBadge({ status, label, className }: { status: string; label?: string; className?: string }) {
  const key = (status || '').toLowerCase().replace(/[\s-]+/g, '_');
  const s = STATUS[key] ?? { tone: 'neutral' as Tone, label: status };
  return <Badge tone={s.tone} dot className={className}>{label ?? s.label}</Badge>;
}

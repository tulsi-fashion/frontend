import { ReactNode } from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '../../lib/utils';
import type { Tone } from './Badge';

const ICON_TONE: Record<Tone, string> = {
  neutral: 'bg-subtle text-ink-2',
  primary: 'bg-primary-soft text-primary',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
  danger: 'bg-danger-soft text-danger',
  info: 'bg-info-soft text-info',
};

interface StatCardProps {
  label: ReactNode;
  value: ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: Tone;
  /** % change vs previous period; null = no comparison */
  delta?: number | null;
  /** set when a drop is good (e.g. expenses) */
  invertDelta?: boolean;
  footer?: ReactNode;
  loading?: boolean;
  onClick?: () => void;
  className?: string;
}

/** KPI tile: label, big number, optional icon / trend / footer line. */
export default function StatCard({ label, value, icon: Icon, tone = 'primary', delta, invertDelta, footer, loading, onClick, className }: StatCardProps) {
  if (loading) {
    return (
      <div className={cn('bg-surface rounded-2xl border border-line shadow-card p-5', className)}>
        <div className="h-3 w-24 rounded bg-subtle animate-pulse" />
        <div className="h-7 w-32 rounded bg-subtle animate-pulse mt-3" />
        <div className="h-3 w-20 rounded bg-subtle animate-pulse mt-3" />
      </div>
    );
  }
  const good = delta != null && (invertDelta ? delta <= 0 : delta >= 0);
  const Comp = onClick ? 'button' : 'div';
  return (
    <Comp
      onClick={onClick}
      className={cn(
        'bg-surface rounded-2xl border border-line shadow-card p-5 text-left w-full',
        onClick && 'hover:border-primary-line hover:shadow-pop cursor-pointer',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted">{label}</p>
        {Icon && (
          <span className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', ICON_TONE[tone])}>
            <Icon className="w-[18px] h-[18px]" />
          </span>
        )}
      </div>
      <p className="text-2xl font-bold text-ink tabular-nums tracking-tight -mt-1 truncate">{value}</p>
      {(delta != null || footer) && (
        <div className="mt-2.5 flex items-center gap-2 text-xs text-muted min-w-0">
          {delta != null && (
            <span className={cn('inline-flex items-center gap-0.5 font-semibold px-1.5 py-0.5 rounded-md', good ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger')}>
              {delta >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              {Math.abs(delta).toFixed(1)}%
            </span>
          )}
          {footer && <span className="truncate">{footer}</span>}
        </div>
      )}
    </Comp>
  );
}

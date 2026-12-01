'use client';
import { ReactNode, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../../lib/utils';

export interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
}

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: SegmentOption<T>[];
  size?: 'sm' | 'md';
  className?: string;
  /** stretch segments to fill the width */
  block?: boolean;
}

/** Pill-style toggle group for 2–6 mutually exclusive choices (filters, chart modes, payment method…). */
export default function Segmented<T extends string>({ value, onChange, options, size = 'md', className, block }: SegmentedProps<T>) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState({ left: 0, width: 0 });

  // slide the white highlight under the active option
  useLayoutEffect(() => {
    const measure = () => {
      const el = wrapRef.current?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!el) return;
      setPill({ left: el.offsetLeft, width: el.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (wrapRef.current) ro.observe(wrapRef.current);
    return () => ro.disconnect();
  }, [value, options.length]);

  return (
    <div ref={wrapRef} role="tablist" className={cn('relative inline-flex items-center gap-0.5 p-1 rounded-xl bg-subtle border border-line-soft overflow-x-auto scrollbar-hide max-w-full', block && 'flex w-full', className)}>
      <span
        aria-hidden
        className={cn('absolute top-1 bottom-1 rounded-lg bg-surface shadow-card ring-1 ring-line', pill.width ? 'opacity-100' : 'opacity-0')}
        style={{ left: pill.left, width: pill.width, transition: 'left .28s cubic-bezier(.2,.8,.2,1), width .28s cubic-bezier(.2,.8,.2,1), opacity .2s' }}
      />
      {options.map(o => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative z-[1] inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap',
              size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-[13px]',
              block && 'flex-1',
              active ? 'text-ink' : 'text-muted hover:text-ink',
            )}
          >
            {Icon && <Icon className="w-3.5 h-3.5" />}
            {o.label}
            {o.count != null && (
              <span className={cn('min-w-5 px-1.5 rounded-full text-[11px] font-semibold tabular-nums', active ? 'bg-primary-soft text-primary' : 'bg-line-soft text-muted')}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/** Underlined tabs for switching sections inside a page or card. */
export function Tabs<T extends string>({ value, onChange, options, className }: Omit<SegmentedProps<T>, 'size' | 'block'>) {
  return (
    <div role="tablist" className={cn('flex items-center gap-5 border-b border-line overflow-x-auto scrollbar-hide', className)}>
      {options.map(o => {
        const active = o.value === value;
        const Icon = o.icon;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              'relative inline-flex items-center gap-1.5 pb-2.5 pt-1 text-sm font-medium whitespace-nowrap',
              active ? 'text-primary' : 'text-muted hover:text-ink',
            )}
          >
            {Icon && <Icon className="w-4 h-4" />}
            {o.label}
            {o.count != null && <span className="text-xs text-faint tabular-nums">{o.count}</span>}
            <span className={cn('absolute left-0 right-0 -bottom-px h-0.5 rounded-full bg-primary transition-transform duration-200 origin-center', active ? 'scale-x-100' : 'scale-x-0')} />
          </button>
        );
      })}
    </div>
  );
}

/** Small toggle chip (category quick-picks, multi filters). */
export function Chip({ active, onClick, children, className }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 h-7 px-3 rounded-full border text-xs font-medium active:scale-95',
        active ? 'bg-primary border-primary text-white' : 'bg-surface border-line text-ink-2 hover:border-primary-line hover:text-primary',
        className,
      )}
    >
      {children}
    </button>
  );
}

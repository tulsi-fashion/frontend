'use client';
import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { PieChart, Pie, Cell, Tooltip } from 'recharts';
import { Truck, Wallet, ArrowRight, Receipt } from 'lucide-react';
import { api } from '../../lib/api';
import { money, today, cn } from '../../lib/utils';
import { theme, chartPalette } from '../../lib/theme';
import { Card, CardHeader, ButtonLink, Skeleton, EmptyState } from '../ui';

/* ──────────────────────────────────────────────────────────────
   Shared chart pieces (used by dashboard + reports pages too).
   The kit has no chart primitives yet, so they live here.
   ────────────────────────────────────────────────────────────── */

/** Compact rupee ticks: ₹950, ₹12k, ₹1.2L, ₹3.4Cr */
export function compactMoney(v: number): string {
  const n = Number(v) || 0;
  const a = Math.abs(n);
  const s = n < 0 ? '-' : '';
  const f = (x: number) => (x >= 10 ? Math.round(x).toString() : x.toFixed(1).replace(/\.0$/, ''));
  if (a >= 1e7) return `${s}₹${f(a / 1e7)}Cr`;
  if (a >= 1e5) return `${s}₹${f(a / 1e5)}L`;
  if (a >= 1e3) return `${s}₹${f(a / 1e3)}k`;
  return `${s}₹${Math.round(a)}`;
}

/** Minimal axis props: no axis / tick lines, muted 11px ticks. */
export const axisProps = {
  axisLine: false,
  tickLine: false,
  tick: { fill: theme.muted, fontSize: 11 },
  tickMargin: 8,
} as const;

interface TooltipEntry { name?: string | number; value?: unknown; color?: string; stroke?: string; fill?: string; dataKey?: unknown; payload?: { fill?: string } }

/** Kit-styled Recharts tooltip: white card, colored dot per series, tabular values. */
export function ChartTooltip({ active, payload, label, format = money, colors }: {
  active?: boolean;
  payload?: readonly TooltipEntry[];
  label?: ReactNode;
  format?: (n: number) => string;
  /** override dot colour by dataKey (gradient-filled series report a url() fill) */
  colors?: Record<string, string>;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-surface rounded-xl border border-line shadow-pop px-3 py-2.5 min-w-40 text-xs">
      {label != null && label !== '' && <p className="font-semibold text-ink mb-1.5">{label}</p>}
      <ul className="space-y-1">
        {payload.map((p, i) => {
          const c = colors?.[String(p.dataKey)] ?? p.payload?.fill ?? p.stroke ?? p.color ?? p.fill ?? theme.primary;
          return (
            <li key={i} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-2 text-muted">
                <span className="w-2 h-2 rounded-full shrink-0" style={{ background: c }} />
                {p.name}
              </span>
              <span className="font-semibold text-ink tabular-nums">{format(Number(p.value))}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface DonutSlice { name: string; value: number; color?: string }

/** Donut with the total in the middle and a legend list (label · amount · %) beside it. */
export function DonutChart({ data, centerLabel = 'Total', format = money, size = 168, stacked, className, legendClassName }: {
  data: DonutSlice[];
  centerLabel?: string;
  format?: (n: number) => string;
  size?: number;
  /** always put the legend under the donut (narrow cards) */
  stacked?: boolean;
  className?: string;
  legendClassName?: string;
}) {
  const slices = data.map((d, i) => ({ ...d, color: d.color ?? chartPalette[i % chartPalette.length] }));
  const total = slices.reduce((s, d) => s + (Number(d.value) || 0), 0);
  return (
    <div className={cn('flex flex-col items-center gap-5 tf-fade-in', !stacked && 'sm:flex-row', className)}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        <PieChart width={size} height={size}>
          <Pie
            data={slices} dataKey="value" nameKey="name" cx="50%" cy="50%"
            innerRadius="66%" outerRadius="100%" paddingAngle={2} cornerRadius={4}
            stroke="none" startAngle={90} endAngle={-270} animationDuration={700}
          >
            {slices.map((s, i) => <Cell key={i} fill={s.color} />)}
          </Pie>
          <Tooltip content={(p) => <ChartTooltip {...(p as object)} format={format} />} />
        </PieChart>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none px-6 text-center">
          <span className="text-[11px] text-muted">{centerLabel}</span>
          <span className="text-base font-bold text-ink tabular-nums leading-tight truncate max-w-full">{compactMoney(total)}</span>
        </div>
      </div>
      <ul className={cn('w-full min-w-0 space-y-2.5 text-[13px]', legendClassName)}>
        {slices.map(s => {
          const pct = total > 0 ? (s.value / total) * 100 : 0;
          return (
            <li key={s.name} className="flex items-center gap-2.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
              <span className="flex-1 min-w-0 truncate text-ink-2 capitalize">{s.name}</span>
              <span className="font-semibold text-ink tabular-nums whitespace-nowrap">{format(s.value)}</span>
              <span className="w-12 text-right text-xs text-muted tabular-nums">{pct.toFixed(1)}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────── */

interface VendorSummary { vendor_count: number; total_due: number; period_purchase: number; period_paid: number }
interface ExpenseSummary { total: number; by_category: { category: string; total: number }[] }

/** Dashboard-only analytics for the Vendors & Expenses modules: totals for this month, no line items. */
export default function SpendAnalytics() {
  const [vendor, setVendor] = useState<VendorSummary | null>(null);
  const [expense, setExpense] = useState<ExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ym = today().slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const qs = `from=${ym}-01&to=${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    Promise.all([api.get(`/api/vendors/summary?${qs}`), api.get(`/api/expenses/summary?${qs}`)])
      .then(([v, e]) => {
        setVendor(v?.success?.data || null);
        setExpense(e?.success?.data || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const monthName = new Date().toLocaleDateString('en-IN', { month: 'long' });
  const bought = vendor?.period_purchase || 0;
  const paid = vendor?.period_paid || 0;
  const vendorDue = vendor?.total_due || 0;
  const paidPct = bought > 0 ? Math.min(100, (paid / bought) * 100) : paid > 0 ? 100 : 0;
  const cats = expense?.by_category || [];
  // Top 4 categories, the rest folded into "Other" so the donut stays readable.
  const donut: DonutSlice[] = cats.length > 5
    ? [...cats.slice(0, 4).map(c => ({ name: c.category, value: c.total })), { name: 'Other', value: cats.slice(4).reduce((s, c) => s + c.total, 0), color: theme.lineStrong }]
    : cats.map(c => ({ name: c.category, value: c.total }));

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      {/* Vendor purchases */}
      <Card className="flex flex-col">
        <CardHeader
          icon={Truck}
          title="Vendor purchases"
          description={`Stock bought in ${monthName}`}
          actions={<ButtonLink href="/vendors" variant="ghost" size="sm" iconRight={ArrowRight}>Vendors</ButtonLink>}
        />
        {loading ? (
          <div className="space-y-4">
            <Skeleton className="h-9 w-40" />
            <Skeleton className="h-2.5 w-full rounded-full" />
            <Skeleton className="h-16 w-full rounded-xl" />
          </div>
        ) : (
          <div className="flex-1 flex flex-col tf-fade-in">
            <div className="flex items-end justify-between gap-4 flex-wrap">
              <div>
                <p className="text-xs text-muted">Bought this month</p>
                <p className="text-[26px] font-bold text-ink tabular-nums tracking-tight leading-tight">{money(bought)}</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-muted">Paid this month</p>
                <p className="text-base font-semibold text-success tabular-nums">{money(paid)}</p>
              </div>
            </div>

            <div className="mt-4">
              <div className="h-2.5 rounded-full bg-subtle overflow-hidden">
                <div className="h-full rounded-full bg-success transition-all duration-700 ease-out" style={{ width: `${paidPct}%` }} />
              </div>
              <div className="mt-1.5 flex justify-between text-xs text-muted tabular-nums">
                <span>{paidPct.toFixed(0)}% of this month&apos;s purchases paid</span>
                <span>{vendor?.vendor_count ?? 0} vendors</span>
              </div>
            </div>

            <Link href="/vendors" className="mt-auto pt-4 group">
              <div className={cn(
                'flex items-center justify-between gap-3 rounded-xl border px-4 py-3 transition-colors',
                vendorDue > 0 ? 'bg-danger-soft border-danger-line' : 'bg-success-soft border-success-line',
              )}>
                <div>
                  <p className="text-xs text-ink-2">Total vendor due</p>
                  <p className={cn('text-lg font-bold tabular-nums', vendorDue > 0 ? 'text-danger' : 'text-success')}>{money(vendorDue)}</p>
                </div>
                <ArrowRight className={cn('w-4 h-4 transition-transform group-hover:translate-x-0.5', vendorDue > 0 ? 'text-danger' : 'text-success')} />
              </div>
            </Link>
          </div>
        )}
      </Card>

      {/* Expenses */}
      <Card>
        <CardHeader
          icon={Wallet}
          title="Expenses"
          description={`Shop spending in ${monthName} · ${money(expense?.total || 0)}`}
          actions={<ButtonLink href="/expenses" variant="ghost" size="sm" iconRight={ArrowRight}>Expenses</ButtonLink>}
        />
        {loading ? (
          <div className="flex items-center gap-5">
            <Skeleton className="w-[148px] h-[148px] rounded-full shrink-0" />
            <div className="flex-1 space-y-3">
              {[0, 1, 2, 3].map(i => <Skeleton key={i} className="h-4" />)}
            </div>
          </div>
        ) : donut.length === 0 ? (
          <EmptyState icon={Receipt} title="No expenses this month" compact />
        ) : (
          <DonutChart data={donut} size={148} centerLabel="Spent" />
        )}
      </Card>
    </div>
  );
}

'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ComposedChart, Line, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import {
  TrendingUp, Package, AlertTriangle, IndianRupee, RefreshCw,
  ShoppingBag, Wallet, Receipt, BarChart3, Boxes, CalendarRange, ChartColumn, ChartLine, ChartArea,
} from 'lucide-react';
import Link from 'next/link';
import { api } from '../../../lib/api';
import { money, formatDate, today } from '../../../lib/utils';
import { theme, chartStyle } from '../../../lib/theme';
import { Sale } from '../../../types';
import {
  PageHeader, PageBody, Button, Card, CardHeader, Field, Select, DatePicker, StatCard,
  Segmented, Alert, Badge, StatusBadge, EmptyState, Skeleton, SkeletonRows, RefreshBar,
  TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';
import { useLoadPhase } from '../../../lib/hooks';
import SpendAnalytics, { ChartTooltip, DonutChart, axisProps, compactMoney } from '../../../components/dashboard/SpendAnalytics';

type Preset = 'today' | 'yesterday' | 'this_week' | 'last_week' | 'this_month' | 'last_month' | 'this_year' | 'last_year' | 'custom';
type Compare = 'previous_period' | 'previous_year' | 'custom' | 'none';
type ChartTab = 'both' | 'sales' | 'profit';

interface Period {
  from: string; to: string;
  sales: number; profit: number;
  collected: number; due: number;
  bills_count: number; avg_bill: number; items_sold: number;
}
interface SeriesPoint { bucket: string; sales: number; profit: number; bills_count: number; }
interface TopProduct { product_id: string; name: string; qty: number; revenue: number; }
interface PaymentMethodRow { method: string; total: number; count: number; }

interface Analytics {
  preset: Preset;
  granularity: 'day' | 'month' | 'year';
  compare: Compare;
  current: Period;
  previous: Period | null;
  series: SeriesPoint[];
  top_products: TopProduct[];
  by_payment_method: PaymentMethodRow[];
}

interface Stats {
  total_stock: number;
  low_stock_count: number;
  out_of_stock_count: number;
  total_dues: number;
  recent_bills: Sale[];
  stock_alerts: any[];
}

const PRESETS: { value: Preset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'this_week', label: 'This week' },
  { value: 'last_week', label: 'Last week' },
  { value: 'this_month', label: 'This month' },
  { value: 'last_month', label: 'Last month' },
  { value: 'this_year', label: 'This year' },
  { value: 'last_year', label: 'Last year' },
  { value: 'custom', label: 'Custom range' },
];

const COMPARES: { value: Compare; label: string }[] = [
  { value: 'previous_period', label: 'vs previous period' },
  { value: 'previous_year', label: 'vs previous year' },
  { value: 'custom', label: 'vs custom range' },
  { value: 'none', label: 'No comparison' },
];

type ChartKind = 'bar' | 'line' | 'area';
const CHART_KINDS: { value: ChartKind; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { value: 'bar', label: 'Bar', icon: ChartColumn },
  { value: 'line', label: 'Line', icon: ChartLine },
  { value: 'area', label: 'Area', icon: ChartArea },
];

const CHART_TABS: { value: ChartTab; label: string }[] = [
  { value: 'both', label: 'Both' },
  { value: 'sales', label: 'Sales' },
  { value: 'profit', label: 'Gross profit' },
];

function daysBetween(fromStr: string, toStr: string): number {
  const f = new Date(fromStr);
  const t = new Date(toStr);
  return Math.max(1, Math.round((t.getTime() - f.getTime()) / 86400000) + 1);
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function pct(curr: number, prev: number): { value: number; up: boolean | null } {
  if (!prev && !curr) return { value: 0, up: null };
  if (!prev) return { value: 100, up: true };
  const v = ((curr - prev) / Math.abs(prev)) * 100;
  return { value: v, up: v > 0 ? true : v < 0 ? false : null };
}

/** % change for StatCard.delta; null when there is no comparison period. */
function deltaOf(curr: number, prev: number | undefined | null): number | null {
  if (prev === undefined || prev === null) return null;
  return pct(curr, prev).value;
}

function prevFooter(prev: number | undefined | null, fmt: (n: number) => string = money) {
  if (prev === undefined || prev === null) return undefined;
  return <>prev <span className="font-semibold text-ink-2 tabular-nums">{fmt(prev)}</span></>;
}

const count = (n: number) => Number(n || 0).toLocaleString('en-IN');

export default function DashboardPage() {
  // Filters
  const [preset, setPreset] = useState<Preset>('today');
  const [compare, setCompare] = useState<Compare>('none');
  const [customFrom, setCustomFrom] = useState(today());
  const [customTo, setCustomTo] = useState(today());
  const [compareFrom, setCompareFrom] = useState(today());
  const [compareTo, setCompareTo] = useState(today());
  const [compareError, setCompareError] = useState<string | null>(null);

  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  const [stats, setStats] = useState<Stats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const [chartTab, setChartTab] = useState<ChartTab>('both');
  const [chartKind, setChartKind] = useState<ChartKind>('bar');

  const loadAnalytics = useCallback(async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const params = new URLSearchParams({ preset, compare });
      if (preset === 'custom') {
        params.set('from', customFrom);
        params.set('to', customTo);
      }
      if (compare === 'custom') {
        params.set('compare_from', compareFrom);
        params.set('compare_to', compareTo);
      }
      const res = await api.get(`/api/dashboard/analytics?${params.toString()}`);
      if (res?.error) {
        setAnalyticsError(res.error.message || 'Analytics endpoint unavailable');
        setAnalytics(null);
        return;
      }
      const d = res?.success?.data;
      if (d) setAnalytics(d);
      else { setAnalyticsError('No data returned'); setAnalytics(null); }
    } catch {
      setAnalyticsError('Could not reach analytics endpoint');
      setAnalytics(null);
    } finally {
      setAnalyticsLoading(false);
    }
  }, [preset, compare, customFrom, customTo, compareFrom, compareTo]);

  const loadStats = useCallback(async () => {
    setStatsLoading(true);
    try {
      const res = await api.get('/api/dashboard/stats');
      const d = res?.success?.data;
      if (d) {
        setStats({
          total_stock: d.inventory?.total_stock ?? 0,
          low_stock_count: d.inventory?.low_stock_count ?? 0,
          out_of_stock_count: d.inventory?.out_of_stock_count ?? 0,
          total_dues: d.total_dues ?? 0,
          recent_bills: d.recent_bills ?? [],
          stock_alerts: d.stock_alerts ?? [],
        });
      }
    } catch {
      showToast('Failed to load stats', 'error');
    } finally {
      setStatsLoading(false);
    }
  }, []);

  useEffect(() => { loadAnalytics(); }, [loadAnalytics]);
  useEffect(() => { loadStats(); }, [loadStats]);

  // Keep compare range span >= period span whenever either side changes.
  useEffect(() => {
    if (compare !== 'custom') { setCompareError(null); return; }
    const periodFrom = analytics?.current?.from;
    const periodTo = analytics?.current?.to;
    if (!periodFrom || !periodTo) return;
    const periodSpan = daysBetween(periodFrom, periodTo);
    const compareSpan = daysBetween(compareFrom, compareTo);
    if (compareSpan < periodSpan) {
      const needed = addDays(compareFrom, periodSpan - 1);
      setCompareTo(needed);
      setCompareError(`Compare range extended to ${periodSpan} days to match the period.`);
    } else {
      setCompareError(null);
    }
  }, [compare, compareFrom, compareTo, analytics?.current?.from, analytics?.current?.to]);

  const ZERO_PERIOD: Period = {
    from: today(), to: today(),
    sales: 0, profit: 0,
    collected: 0, due: 0,
    bills_count: 0, avg_bill: 0, items_sold: 0,
  };
  const curr: Period = analytics?.current || ZERO_PERIOD;
  const prev: Period | null = analytics?.previous || null;
  const series = analytics?.series || [];
  const topProducts = analytics?.top_products || [];
  const paymentMethods = analytics?.by_payment_method || [];

  const paymentPieData = useMemo(
    () => paymentMethods.filter(p => p.total > 0).map(p => ({ name: p.method, value: p.total })),
    [paymentMethods]
  );

  function refreshAll() { loadAnalytics(); loadStats(); }
  // skeletons only until the first data arrives; later reloads (tab revisit, filter change) keep the
  // current numbers on screen with a progress line on top
  const { initialLoading: analyticsInitial, refreshing: analyticsRefreshing } = useLoadPhase(analyticsLoading);
  const { initialLoading: statsInitial, refreshing: statsRefreshing } = useLoadPhase(statsLoading);


  const showDues = !statsInitial && !!stats && stats.total_dues > 0;
  const showSales = chartTab === 'sales' || chartTab === 'both';
  const showProfit = chartTab === 'profit' || chartTab === 'both';
  // Comparison guide: previous period's sales spread evenly over this period's buckets.
  const prevAvg = prev && series.length ? prev.sales / series.length : null;
  // a line/area needs 2+ points to draw anything; with one point show bars
  const singlePoint = series.length < 2;
  const kind: ChartKind = singlePoint ? 'bar' : chartKind;
  const showDots = series.length <= 14;
  const maxQty = Math.max(1, ...topProducts.map(p => Number(p.qty) || 0));
  const paymentCount = paymentMethods.reduce((s, p) => s + (Number(p.count) || 0), 0);

  return (
    <div>
      <PageHeader
        title="Dashboard"
        subtitle={<>{formatDate(curr.from)} – {formatDate(curr.to)}{prev && <span className="text-faint"> · vs {formatDate(prev.from)} – {formatDate(prev.to)}</span>}</>}
        actions={
          <Button variant="secondary" icon={RefreshCw} onClick={refreshAll} loading={analyticsLoading && statsLoading}>
            Refresh
          </Button>
        }
      />

      <PageBody>
        {/* ── Filter toolbar ────────────────────────────── */}
        <Card padding="sm" className="relative">
          <RefreshBar active={analyticsRefreshing || statsRefreshing} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end gap-3">
            <Field label="Period" className="lg:w-52">
              <Select value={preset} onChange={v => setPreset(v as Preset)} options={PRESETS} searchable={false} compact />
            </Field>
            {preset === 'custom' && (
              <>
                <Field label="From" className="lg:w-44 tf-fade-in">
                  <DatePicker value={customFrom} onChange={v => setCustomFrom(v)} placeholder="From date" clearable={false} compact />
                </Field>
                <Field label="To" className="lg:w-44 tf-fade-in">
                  <DatePicker value={customTo} onChange={v => setCustomTo(v)} placeholder="To date" clearable={false} compact />
                </Field>
              </>
            )}
            <Field label="Compare" className="lg:w-52">
              <Select value={compare} onChange={v => setCompare(v as Compare)} options={COMPARES} searchable={false} compact />
            </Field>
            {compare === 'custom' && (
              <>
                <Field label="Compare from" className="lg:w-44 tf-fade-in">
                  <DatePicker value={compareFrom} onChange={v => setCompareFrom(v)} placeholder="From date" clearable={false} compact />
                </Field>
                <Field label="Compare to" className="lg:w-44 tf-fade-in">
                  <DatePicker value={compareTo} onChange={v => setCompareTo(v)} placeholder="To date" clearable={false} compact />
                </Field>
              </>
            )}
            {analytics?.granularity && (
              <div className="sm:col-span-2 lg:ml-auto lg:self-center text-[13px] text-muted inline-flex items-center gap-1.5">
                <CalendarRange className="w-4 h-4 text-faint" />
                Grouped by <span className="font-medium text-ink capitalize">{analytics.granularity}</span>
              </div>
            )}
          </div>
          {compareError && <Alert tone="warning" className="mt-3">{compareError}</Alert>}
        </Card>

        {analyticsError && (
          <Alert
            tone="warning"
            title="Analytics unavailable"
            action={<Button size="xs" variant="ghost" icon={RefreshCw} onClick={loadAnalytics}>Retry</Button>}
          >
            {analyticsError}. Showing zero defaults — restart the backend if you just added the endpoint.
          </Alert>
        )}

        {/* ── Hero KPIs ────────────────────────────────── */}
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
          {analyticsInitial ? (
            [...Array(4)].map((_, i) => <StatCard key={i} label="" value="" loading />)
          ) : (
            <>
              <StatCard className="tf-fade-in" label="Sales" value={money(curr.sales)} icon={IndianRupee} tone="primary"
                delta={deltaOf(curr.sales, prev?.sales)} footer={prevFooter(prev?.sales)} />
              <StatCard className="tf-fade-in" label="Gross profit" value={money(curr.profit)} icon={TrendingUp} tone="success"
                delta={deltaOf(curr.profit, prev?.profit)} footer={prevFooter(prev?.profit)} />
              <StatCard className="tf-fade-in" label="Bills issued" value={count(curr.bills_count)} icon={Receipt} tone="neutral"
                delta={deltaOf(curr.bills_count, prev?.bills_count)} footer={prevFooter(prev?.bills_count, count)} />
              <StatCard className="tf-fade-in" label="Avg bill" value={money(curr.avg_bill)} icon={ShoppingBag} tone="neutral"
                delta={deltaOf(curr.avg_bill, prev?.avg_bill)} footer={prevFooter(prev?.avg_bill)} />
            </>
          )}
        </div>

        {/* ── Primary trend + side KPIs ────────────────── */}
        <div className="grid lg:grid-cols-3 gap-5">
          <Card className="lg:col-span-2 min-w-0">
            <div className="flex items-start justify-between gap-3 flex-wrap mb-5">
              <div>
                <p className="text-[13px] font-medium text-muted">Sales trend</p>
                {analyticsInitial ? <Skeleton className="h-8 w-40 mt-1" /> : (
                  <div className="flex items-baseline gap-x-2 flex-wrap tf-fade-in">
                    <p className="text-[28px] font-bold text-ink tabular-nums tracking-tight leading-tight">{money(curr.sales)}</p>
                    <p className="text-[13px] text-muted">profit <span className="font-semibold text-success tabular-nums">{money(curr.profit)}</span></p>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <Segmented size="sm" value={chartTab} onChange={setChartTab} options={CHART_TABS} />
                <Segmented size="sm" value={kind} onChange={setChartKind} options={CHART_KINDS} />
              </div>
            </div>
            {singlePoint && series.length === 1 && chartKind !== 'bar' && (
              <p className="-mt-3 mb-3 text-xs text-muted tf-fade-in">Only one {analytics?.granularity === 'month' ? 'month' : 'day'} in this range — showing bars. Pick a wider range to see a line.</p>
            )}
            {analyticsInitial ? (
              <Skeleton className="h-[300px] rounded-xl" />
            ) : series.length === 0 ? (
              <EmptyState icon={BarChart3} title="No sales in this period" description="Try a wider date range." className="h-[300px] py-0" />
            ) : (
              <div className="tf-fade-in">
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart key={kind} data={series} margin={{ top: 8, right: 8, left: -4, bottom: 0 }} barGap={6}>
                    <defs>
                      <linearGradient id="dashSalesFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={theme.primary} stopOpacity={0.24} />
                        <stop offset="100%" stopColor={theme.primary} stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="dashProfitFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={theme.profit} stopOpacity={0.14} />
                        <stop offset="100%" stopColor={theme.profit} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid {...chartStyle.grid} />
                    <XAxis dataKey="bucket" {...axisProps} minTickGap={16} />
                    <YAxis {...axisProps} width={52} tickFormatter={v => compactMoney(Number(v))} />
                    <Tooltip
                      cursor={kind === 'bar' ? { fill: theme.subtle } : { stroke: theme.lineStrong, strokeDasharray: '4 4' }}
                      content={(p) => <ChartTooltip {...(p as object)} colors={{ sales: theme.primary, profit: theme.profit }} />}
                    />
                    {showSales && prevAvg != null && (
                      <ReferenceLine
                        y={prevAvg}
                        stroke={theme.faint}
                        strokeDasharray="5 5"
                        label={{ value: 'Prev. period avg', position: 'insideTopRight', fill: theme.muted, fontSize: 11 }}
                      />
                    )}
                    {kind === 'bar' && showSales && (
                      <Bar dataKey="sales" name="Sales" fill={theme.primary} radius={[6, 6, 0, 0]} maxBarSize={kind === 'bar' && singlePoint ? 72 : 32} animationDuration={700} />
                    )}
                    {kind === 'bar' && showProfit && (
                      <Bar dataKey="profit" name="Gross profit" fill={theme.profit} radius={[6, 6, 0, 0]} maxBarSize={singlePoint ? 72 : 32} animationDuration={700} />
                    )}
                    {kind === 'line' && showSales && (
                      <Line type="monotone" dataKey="sales" name="Sales" stroke={theme.primary} strokeWidth={2.5}
                        dot={showDots ? { r: 3.5, fill: theme.surface, stroke: theme.primary, strokeWidth: 2 } : false}
                        activeDot={{ r: 5, fill: theme.primary, stroke: theme.surface, strokeWidth: 2 }} animationDuration={700} />
                    )}
                    {kind === 'line' && showProfit && (
                      <Line type="monotone" dataKey="profit" name="Gross profit" stroke={theme.profit} strokeWidth={2.5}
                        dot={showDots ? { r: 3.5, fill: theme.surface, stroke: theme.profit, strokeWidth: 2 } : false}
                        activeDot={{ r: 5, fill: theme.profit, stroke: theme.surface, strokeWidth: 2 }} animationDuration={700} />
                    )}
                    {kind === 'area' && showSales && (
                      <Area type="monotone" dataKey="sales" name="Sales" stroke={theme.primary} strokeWidth={2.5}
                        fill="url(#dashSalesFill)" dot={false}
                        activeDot={{ r: 5, fill: theme.primary, stroke: theme.surface, strokeWidth: 2 }} animationDuration={700} />
                    )}
                    {kind === 'area' && showProfit && (
                      <Area type="monotone" dataKey="profit" name="Gross profit" stroke={theme.profit} strokeWidth={2}
                        fill={chartTab === 'profit' ? 'url(#dashProfitFill)' : 'none'} dot={false}
                        activeDot={{ r: 5, fill: theme.profit, stroke: theme.surface, strokeWidth: 2 }} animationDuration={700} />
                    )}
                  </ComposedChart>
                </ResponsiveContainer>
                <div className="mt-3 flex items-center gap-4 flex-wrap text-xs text-muted">
                  {showSales && <LegendDot color={theme.primary} label="Sales" />}
                  {showProfit && <LegendDot color={theme.profit} label="Gross profit" />}
                  {showSales && prevAvg != null && <LegendDot dashed color={theme.faint} label="Previous period (avg)" />}
                </div>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-2 lg:grid-cols-1 gap-4 content-start">
            {analyticsInitial ? (
              [...Array(2)].map((_, i) => <StatCard key={i} label="" value="" loading />)
            ) : (
              <>
                <StatCard className="tf-fade-in" label="Items sold" value={count(curr.items_sold)} icon={Package} tone="neutral"
                  delta={deltaOf(curr.items_sold, prev?.items_sold)} footer={prevFooter(prev?.items_sold, count)} />
                <StatCard className="tf-fade-in" label="Collected" value={money(curr.collected)} icon={Wallet} tone="success"
                  delta={deltaOf(curr.collected, prev?.collected)} footer={prevFooter(prev?.collected)} />
              </>
            )}
            {showDues && stats && (
              <div className="col-span-2 lg:col-span-1 rounded-2xl border border-danger-line bg-danger-soft p-5 tf-fade-in">
                <div className="flex items-start justify-between gap-3">
                  <p className="text-[13px] font-medium text-danger">Outstanding dues (all time)</p>
                  <AlertTriangle className="w-[18px] h-[18px] text-danger" />
                </div>
                <p className="text-2xl font-bold text-danger tabular-nums tracking-tight">{money(stats.total_dues)}</p>
                <p className="mt-2 text-xs text-ink-2">Unpaid customer balances</p>
              </div>
            )}
          </div>
        </div>

        {/* ── Secondary charts ─────────────────────────── */}
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-5">
          {/* Payment methods donut */}
          <Card className="min-w-0">
            <CardHeader title="Payment methods" description={`${count(paymentCount)} payments in this period`} />
            {analyticsInitial ? (
              <div className="flex flex-col items-center gap-4">
                <Skeleton className="h-[160px] w-[160px] rounded-full" />
                <SkeletonRows rows={3} rowClassName="h-4" className="w-full" />
              </div>
            ) : paymentPieData.length === 0 ? (
              <EmptyState icon={Wallet} title="No payments yet" compact />
            ) : (
              <DonutChart
                stacked
                size={160}
                centerLabel="Received"
                data={paymentMethods.filter(p => p.total > 0).map(p => ({ name: `${p.method} · ${p.count}`, value: p.total }))}
              />
            )}
          </Card>

          {/* Bills per bucket */}
          <Card className="min-w-0">
            <CardHeader title="Bills issued" description={`Per ${analytics?.granularity ?? 'day'} · ${count(curr.bills_count)} total`} />
            {analyticsInitial ? (
              <Skeleton className="h-[220px] rounded-xl" />
            ) : series.length === 0 ? (
              <EmptyState icon={Receipt} title="No bills in this period" compact />
            ) : (
              <div className="tf-fade-in">
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={series} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                    <CartesianGrid {...chartStyle.grid} />
                    <XAxis dataKey="bucket" {...axisProps} minTickGap={12} />
                    <YAxis {...axisProps} width={40} allowDecimals={false} />
                    <Tooltip
                      cursor={{ fill: theme.subtle }}
                      content={(p) => <ChartTooltip {...(p as object)} format={count} />}
                    />
                    <Bar dataKey="bills_count" name="Bills" fill={theme.primary} radius={[6, 6, 0, 0]} maxBarSize={32} animationDuration={700} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </Card>

          {/* Top products */}
          <Card className="min-w-0 md:col-span-2 xl:col-span-1">
            <CardHeader title="Top products" description="By quantity sold in this period" />
            {analyticsInitial ? (
              <SkeletonRows rows={5} rowClassName="h-9" />
            ) : topProducts.length === 0 ? (
              <EmptyState icon={Package} title="No sales in this period" compact />
            ) : (
              <ul className="space-y-3.5 tf-fade-in">
                {topProducts.map((p, i) => (
                  <li key={p.product_id} className="min-w-0">
                    <div className="flex items-baseline justify-between gap-3 text-[13px]">
                      <span className="min-w-0 truncate text-ink">
                        <span className="text-faint tabular-nums mr-2">{i + 1}</span>
                        <span className="font-medium">{p.name}</span>
                      </span>
                      <span className="shrink-0 font-semibold text-ink tabular-nums">{money(p.revenue)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="flex-1 h-1.5 rounded-full bg-subtle overflow-hidden">
                        <div className="h-full rounded-full bg-primary transition-all duration-700 ease-out" style={{ width: `${(Number(p.qty) / maxQty) * 100}%` }} />
                      </div>
                      <span className="w-16 text-right text-xs text-muted tabular-nums">{p.qty} units</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {/* ── Recent bills + stock alerts ──────────────── */}
        <div className="grid xl:grid-cols-3 gap-5">
          <Card padding="none" className="xl:col-span-2 min-w-0">
            <CardHeader bordered title="Recent bills" description="Latest invoices across all customers" />
            {statsInitial ? (
              <SkeletonRows rows={5} className="p-5" />
            ) : !stats?.recent_bills?.length ? (
              <EmptyState icon={Receipt} title="No recent bills" compact />
            ) : (
              <TableWrap flush className="tf-fade-in">
                <THead>
                  <Th>Invoice</Th>
                  <Th>Customer</Th>
                  <Th>Date</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Paid</Th>
                  <Th>Status</Th>
                </THead>
                <TBody>
                  {(stats.recent_bills as Sale[]).map(bill => (
                    <Tr key={bill.id}>
                      <Td className="font-mono text-xs whitespace-nowrap">
                        {bill.customer_id ? (
                          <Link href={`/invoice/${bill.invoice_no}/${bill.customer_id}`} className="text-primary font-semibold hover:underline">
                            {bill.invoice_no}
                          </Link>
                        ) : (
                          <span className="text-primary font-semibold">{bill.invoice_no}</span>
                        )}
                      </Td>
                      <Td className="text-ink whitespace-nowrap">{bill.customer_name || '—'}</Td>
                      <Td className="text-muted whitespace-nowrap">{formatDate(bill.date)}</Td>
                      <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(bill.total)}</Td>
                      <Td align="right" className="tabular-nums whitespace-nowrap">{money(bill.amount_paid)}</Td>
                      <Td><StatusBadge status={bill.payment_status} /></Td>
                    </Tr>
                  ))}
                </TBody>
              </TableWrap>
            )}
          </Card>

          <Card padding="none" className="min-w-0">
            <CardHeader
              bordered
              title="Stock alerts"
              description="Low or out of stock variants"
              actions={!statsInitial && !!stats?.stock_alerts?.length ? <Badge tone="warning">{stats.stock_alerts.length}</Badge> : undefined}
            />
            {statsInitial ? (
              <SkeletonRows rows={4} rowClassName="h-10" className="p-5" />
            ) : !stats?.stock_alerts?.length ? (
              <EmptyState icon={Boxes} title="All stock levels are healthy" compact />
            ) : (
              <ul className="divide-y divide-line-soft max-h-[420px] overflow-y-auto tf-fade-in">
                {stats.stock_alerts.map((v: any) => (
                  <li key={v.id} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-soft transition-colors">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink truncate">{v.product?.name}</p>
                      <p className="text-xs text-muted truncate"><span className="font-mono">{v.product?.sku}</span> · {v.size_info?.name}</p>
                    </div>
                    {v.stock === 0
                      ? <Badge tone="danger" dot>Out of stock</Badge>
                      : <Badge tone="warning" dot><span className="tabular-nums">{v.stock}</span> left</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        {/* ── Vendor purchases & expenses (analytics only) ── */}
        <SpendAnalytics />
      </PageBody>
    </div>
  );
}

function LegendDot({ color, label, dashed }: { color: string; label: string; dashed?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      {dashed
        ? <span className="w-4 border-t-2 border-dashed" style={{ borderColor: color }} />
        : <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} />}
      {label}
    </span>
  );
}

'use client';
import { useEffect, useMemo, useState } from 'react';
import {
  Tooltip, BarChart, Bar, AreaChart, Area, ReferenceLine,
  XAxis, YAxis, CartesianGrid, ResponsiveContainer,
} from 'recharts';
import {
  Download, TrendingUp, Filter, RotateCcw, ChevronDown, Search, Play,
  Package, CreditCard, PieChart as PieIcon, Receipt,
  IndianRupee, Wallet, Tag, Boxes, History, ChartColumn, ChartLine, ChartArea,
} from 'lucide-react';
import { api } from '../../../lib/api';
import { money, formatDate, today, cn } from '../../../lib/utils';
import { theme, chartStyle } from '../../../lib/theme';
import { Sale } from '../../../types';
import {
  PageHeader, PageBody, Button, Card, CardHeader, Field, Input, Select, MultiSelect, DatePicker,
  StatCard, Segmented, Chip, Badge, StatusBadge, EmptyState, Skeleton,
  TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';
import { ChartTooltip, DonutChart, axisProps, compactMoney } from '../../../components/dashboard/SpendAnalytics';

/* ────────── Types ────────── */
interface Summary {
  total_sales: number; total_cogs: number; gross_profit: number;
  gross_margin_pct: number;
  total_discount: number; total_paid: number; total_due: number;
  invoice_count: number;
  avg_invoice_value: number; min_invoice_value: number; max_invoice_value: number;
}
interface Comparison {
  prev_from: string; prev_to: string;
  prev_sales: number; prev_profit: number; prev_invoice_count: number;
  sales_change_pct: number | null;
  profit_change_pct: number | null;
  invoices_change_pct: number | null;
}
interface Breakdown {
  date?: string; period?: string; period_start?: string;
  sales: number; gross_profit: number; invoice_count: number;
}
interface BestSeller {
  product_id: string; sku: string; name: string; size: string; barcode: string;
  units_sold: number; revenue: number; profit: number;
}
interface CategoryWise { category: string; units_sold: number; revenue: number; profit: number; }
interface PaymentWise { payment_method: string; count: number; total: number; }
interface StatusWise { payment_status: string; count: number; total: number; due_amount: number; }
interface TopCustomer { customer_name: string; customer_phone: string; invoice_count: number; total_spent: number; total_profit: number; }

interface ReportData {
  summary: Summary;
  comparison: Comparison;
  group_by: 'day' | 'week' | 'month';
  daily_breakdown: Breakdown[];
  weekly_breakdown: Breakdown[];
  monthly_breakdown: Breakdown[];
  best_selling: BestSeller[];
  category_wise: CategoryWise[];
  payment_wise: PaymentWise[];
  status_wise: StatusWise[];
  top_customers: TopCustomer[];
  invoices_list: Sale[];
  date_range: { from: string; to: string };
  available_payment_methods: string[];
}

/* ────────── Date helpers ────────── */
function firstOfMonth() { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; }
function shift(d: string, days: number) { const dt = new Date(d + 'T00:00:00'); dt.setDate(dt.getDate() + days); return dt.toISOString().slice(0, 10); }
function startOfWeek() {
  const d = new Date(); const day = d.getDay(); const diff = (day === 0 ? -6 : 1 - day);
  d.setDate(d.getDate() + diff); return d.toISOString().slice(0, 10);
}
function monthsAgo(n: number) { const d = new Date(); d.setMonth(d.getMonth() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`; }
function endOfLastMonth() { const d = new Date(); d.setDate(0); return d.toISOString().slice(0, 10); }
function startOfYear() { const d = new Date(); return `${d.getFullYear()}-01-01`; }

const PRESETS = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'this_week', label: 'This Week' },
  { value: 'last_7', label: 'Last 7 Days' },
  { value: 'last_30', label: 'Last 30 Days' },
  { value: 'this_month', label: 'This Month' },
  { value: 'last_month', label: 'Last Month' },
  { value: 'this_year', label: 'This Year' },
  { value: 'custom', label: 'Custom Range' },
];
function presetRange(key: string): { from: string; to: string } {
  const t = today();
  switch (key) {
    case 'today': return { from: t, to: t };
    case 'yesterday': { const y = shift(t, -1); return { from: y, to: y }; }
    case 'this_week': return { from: startOfWeek(), to: t };
    case 'last_7': return { from: shift(t, -6), to: t };
    case 'last_30': return { from: shift(t, -29), to: t };
    case 'this_month': return { from: firstOfMonth(), to: t };
    case 'last_month': return { from: monthsAgo(1), to: endOfLastMonth() };
    case 'this_year': return { from: startOfYear(), to: t };
    default: return { from: firstOfMonth(), to: t };
  }
}

/* ────────── UI atoms ────────── */
/** Labelled share-of-total row with an animated bar (payment methods, categories). */
function ShareRow({ title, meta, value, sub, pct }: { title: React.ReactNode; meta: React.ReactNode; value: string; sub?: string; pct: number }) {
  return (
    <div className="py-3 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink truncate">{title}</p>
          <p className="text-xs text-muted mt-0.5 tabular-nums">{meta}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-semibold text-ink tabular-nums">{value}</p>
          {sub && <p className="text-xs text-muted tabular-nums">{sub}</p>}
        </div>
      </div>
      <div className="h-1.5 mt-2 bg-subtle rounded-full overflow-hidden">
        <div className="h-full bg-primary rounded-full transition-all duration-500 ease-out" style={{ width: `${Math.min(100, pct)}%` }} />
      </div>
    </div>
  );
}

const PAYMENT_STATUS_OPTIONS = [
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'due', label: 'Unpaid / Due' },
];
const SORT_FIELDS = [
  { value: 'date_asc', label: 'Date ↑' },
  { value: 'date_desc', label: 'Date ↓' },
  { value: 'total_desc', label: 'Total ↓' },
  { value: 'total_asc', label: 'Total ↑' },
  { value: 'profit_desc', label: 'Profit ↓' },
  { value: 'due_desc', label: 'Due ↓' },
];

/* ────────── Page ────────── */
export default function ReportsPage() {
  const [preset, setPreset] = useState<string>('this_month');
  const [fromDate, setFromDate] = useState(firstOfMonth());
  const [toDate, setToDate] = useState(today());
  const [paymentMethods, setPaymentMethods] = useState<string[]>([]);
  const [paymentStatuses, setPaymentStatuses] = useState<string[]>([]);
  const [customer, setCustomer] = useState('');
  const [minTotal, setMinTotal] = useState('');
  const [maxTotal, setMaxTotal] = useState('');
  const [groupBy, setGroupBy] = useState<'day' | 'week' | 'month'>('day');
  const [sortBy, setSortBy] = useState('date_asc');
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [chartType, setChartType] = useState<'bar' | 'line' | 'area'>('bar');

  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const [availableMethods, setAvailableMethods] = useState<string[]>([]);

  // Apply preset
  useEffect(() => {
    if (preset === 'custom') return;
    const r = presetRange(preset);
    setFromDate(r.from); setToDate(r.to);
  }, [preset]);

  function buildQuery(): string {
    const p = new URLSearchParams();
    p.set('from', fromDate); p.set('to', toDate);
    if (paymentMethods.length) p.set('payment_methods', paymentMethods.join(','));
    if (paymentStatuses.length) p.set('payment_statuses', paymentStatuses.join(','));
    if (customer.trim()) p.set('customer', customer.trim());
    if (minTotal) p.set('min_total', minTotal);
    if (maxTotal) p.set('max_total', maxTotal);
    p.set('group_by', groupBy);
    return p.toString();
  }

  async function runReport() {
    if (!fromDate || !toDate) { showToast('Pick a date range first', 'error'); return; }
    if (fromDate > toDate) { showToast('"From" date must be before "To" date', 'error'); return; }
    setLoading(true);
    try {
      const res = await api.get(`/api/reports?${buildQuery()}`);
      const payload: ReportData | undefined = res?.success?.data;
      if (!payload) { showToast(res?.error?.message || 'Failed to load report', 'error'); return; }
      setData(payload);
      if (payload.available_payment_methods?.length) setAvailableMethods(payload.available_payment_methods);
    } catch {
      showToast('Failed to load report', 'error');
    } finally {
      setLoading(false);
    }
  }

  // Auto run on first mount
  useEffect(() => { runReport(); /* eslint-disable-next-line */ }, []);

  function resetFilters() {
    setPreset('this_month');
    const r = presetRange('this_month');
    setFromDate(r.from); setToDate(r.to);
    setPaymentMethods([]); setPaymentStatuses([]);
    setCustomer(''); setMinTotal(''); setMaxTotal('');
    setGroupBy('day'); setSortBy('date_asc');
  }

  function exportCSV() {
    window.open(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/reports/export-csv?${buildQuery()}`, '_blank');
  }

  function exportInvoicesCSV() {
    if (!data) return;
    const rows = [
      ['Invoice No', 'Date', 'Customer', 'Phone', 'Items', 'Subtotal', 'Discount', 'Total', 'Paid', 'Due', 'COGS', 'Profit', 'Method', 'Status'],
      ...sortedInvoices.map(inv => [
        inv.invoice_no, inv.date, inv.customer_name || '', inv.customer_phone || '',
        inv.items?.length ?? 0, inv.subtotal, inv.discount, inv.total,
        inv.amount_paid, inv.amount_due, inv.cogs, inv.gross_profit,
        inv.payment_method, inv.payment_status,
      ]),
    ];
    const csv = rows.map(r => r.map(c => {
      const s = String(c ?? '');
      return s.includes(',') || s.includes('"') ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `tulshi-invoices-${fromDate}-${toDate}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  // Breakdown chart data
  const chartData = useMemo(() => {
    if (!data) return [];
    const list = groupBy === 'month' ? data.monthly_breakdown
      : groupBy === 'week' ? data.weekly_breakdown
      : data.daily_breakdown;
    return list.map(d => ({
      label: d.date || d.period || '',
      sales: Number(d.sales || 0),
      profit: Number(d.gross_profit || 0),
    }));
  }, [data, groupBy]);
  // a line/area needs 2+ points; with one point show bars
  const chartKind = chartData.length < 2 ? 'bar' : chartType;

  // Sorted invoices
  const sortedInvoices = useMemo(() => {
    if (!data) return [] as Sale[];
    const arr = [...(data.invoices_list || [])];
    const cmp = (a: Sale, b: Sale): number => {
      switch (sortBy) {
        case 'date_desc': return b.date.localeCompare(a.date);
        case 'total_desc': return Number(b.total) - Number(a.total);
        case 'total_asc': return Number(a.total) - Number(b.total);
        case 'profit_desc': return Number(b.gross_profit) - Number(a.gross_profit);
        case 'due_desc': return Number(b.amount_due) - Number(a.amount_due);
        case 'date_asc':
        default: return a.date.localeCompare(b.date);
      }
    };
    return arr.sort(cmp);
  }, [data, sortBy]);

  const salesDonut = data ? [
    { name: 'COGS', value: data.summary.total_cogs, color: theme.lineStrong },
    { name: 'Gross profit', value: Math.max(0, data.summary.gross_profit), color: theme.profit },
  ] : [];

  const methodOptions = (availableMethods.length ? availableMethods : ['cash', 'upi', 'card', 'credit', 'mixed'])
    .map(m => ({ value: m, label: m.charAt(0).toUpperCase() + m.slice(1) }));

  const hasActiveFilters =
    paymentMethods.length > 0 || paymentStatuses.length > 0 ||
    !!customer.trim() || !!minTotal || !!maxTotal;

  const prevAvg = data && chartData.length ? data.comparison.prev_sales / chartData.length : null;
  const topSellerChart = (data?.best_selling || []).slice(0, 12).map(p => ({
    label: `${p.name}${p.size ? ` (${p.size})` : ''}`,
    units: Number(p.units_sold) || 0,
  }));

  const activeFilterCount =
    paymentMethods.length + paymentStatuses.length + (customer ? 1 : 0) + (minTotal ? 1 : 0) + (maxTotal ? 1 : 0);
  const groupLabel = groupBy === 'day' ? 'Daily' : groupBy === 'week' ? 'Weekly' : 'Monthly';

  return (
    <div>
      <PageHeader
        title="Reports & analytics"
        subtitle="Sales, profit, payments and best sellers for any date range"
        actions={
          data ? (
            <>
              <Button variant="secondary" icon={Download} onClick={exportInvoicesCSV}>Export invoices</Button>
              <Button icon={Download} onClick={exportCSV}>Export CSV</Button>
            </>
          ) : undefined
        }
      />

      <PageBody>
        {/* ────────── Filter Panel ────────── */}
        <Card padding="none" className="overflow-hidden">
          <button
            type="button"
            onClick={() => setFiltersOpen(o => !o)}
            aria-expanded={filtersOpen}
            className="w-full flex items-center justify-between gap-3 px-5 py-4 hover:bg-soft transition-colors text-left"
          >
            <span className="flex items-center gap-3 min-w-0">
              <span className="w-9 h-9 rounded-lg bg-primary-soft text-primary flex items-center justify-center shrink-0">
                <Filter className="w-[18px] h-[18px]" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-2 flex-wrap">
                  <span className="text-[15px] font-semibold text-ink">Filters & options</span>
                  {hasActiveFilters && <Badge tone="primary" className="tf-fade-in">{activeFilterCount} active</Badge>}
                </span>
                <span className="block text-[13px] text-muted mt-0.5 truncate">
                  {formatDate(fromDate)} – {formatDate(toDate)}
                </span>
              </span>
            </span>
            <ChevronDown className={cn('w-4 h-4 text-muted shrink-0 transition-transform duration-300', filtersOpen && 'rotate-180')} />
          </button>

          <div className={cn('grid transition-[grid-template-rows] duration-300 ease-out', filtersOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
            <div className="overflow-hidden">
              <div className={cn('p-5 border-t border-line-soft space-y-5 transition-opacity duration-300', filtersOpen ? 'opacity-100' : 'opacity-0')}>
                {/* Preset row */}
                <div className="flex flex-wrap gap-2">
                  {PRESETS.map(p => (
                    <Chip key={p.value} active={preset === p.value} onClick={() => setPreset(p.value)}>
                      {p.label}
                    </Chip>
                  ))}
                </div>

                {/* Filter grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Field label="From date">
                    <DatePicker className="w-full" value={fromDate} onChange={v => { setFromDate(v); setPreset('custom'); }} placeholder="From" />
                  </Field>
                  <Field label="To date">
                    <DatePicker className="w-full" value={toDate} onChange={v => { setToDate(v); setPreset('custom'); }} placeholder="To" />
                  </Field>
                  <Field label="Payment methods">
                    <MultiSelect values={paymentMethods} onChange={setPaymentMethods} options={methodOptions} placeholder="All methods" />
                  </Field>
                  <Field label="Payment status">
                    <MultiSelect values={paymentStatuses} onChange={setPaymentStatuses} options={PAYMENT_STATUS_OPTIONS} placeholder="All statuses" />
                  </Field>
                  <Field label="Customer / invoice">
                    <Input icon={Search} value={customer} onChange={e => setCustomer(e.target.value)} placeholder="Name, phone or invoice no." />
                  </Field>
                  <Field label="Min invoice total">
                    <Input type="number" min="0" prefix="₹" value={minTotal} onChange={e => setMinTotal(e.target.value)} placeholder="0" />
                  </Field>
                  <Field label="Max invoice total">
                    <Input type="number" min="0" prefix="₹" value={maxTotal} onChange={e => setMaxTotal(e.target.value)} placeholder="No limit" />
                  </Field>
                  <Field label="Group chart by">
                    <Segmented
                      block
                      value={groupBy}
                      onChange={v => setGroupBy(v)}
                      options={[
                        { value: 'day', label: 'Day' },
                        { value: 'week', label: 'Week' },
                        { value: 'month', label: 'Month' },
                      ]}
                    />
                  </Field>
                </div>

                {/* Actions */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <Button variant="ghost" icon={RotateCcw} onClick={resetFilters}>Reset</Button>
                  <Button icon={Play} onClick={runReport} loading={loading} className="min-w-36">
                    {loading ? 'Generating…' : 'Run report'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </Card>

        {/* ────────── Loading skeleton ────────── */}
        {loading && !data && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              {[...Array(6)].map((_, i) => <StatCard key={i} label="" value="" loading />)}
            </div>
            <Skeleton className="h-80 rounded-2xl" />
          </div>
        )}

        {/* ────────── Results ────────── */}
        {data && (
          <div className={cn('space-y-5 tf-fade-in transition-opacity duration-300', loading && 'opacity-60 pointer-events-none')}>
            {/* KPI cards */}
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
              <StatCard label="Total sales" value={money(data.summary.total_sales)} icon={IndianRupee} tone="primary"
                delta={data.comparison.sales_change_pct} footer="vs previous period" />
              <StatCard label="Gross profit" icon={TrendingUp} tone="success"
                value={<span className={data.summary.gross_profit >= 0 ? 'text-success' : 'text-danger'}>{money(data.summary.gross_profit)}</span>}
                delta={data.comparison.profit_change_pct}
                footer={`Margin ${(data.summary.gross_margin_pct || 0).toFixed(1)}%`} />
              <StatCard label="Invoices" value={Number(data.summary.invoice_count).toLocaleString('en-IN')} icon={Receipt} tone="neutral"
                delta={data.comparison.invoices_change_pct}
                footer={`Avg ${money(data.summary.avg_invoice_value)}`} />
              <StatCard label="COGS" value={money(data.summary.total_cogs)} icon={Boxes} tone="neutral" footer="Cost of goods sold" />
              <StatCard label="Collected" icon={Wallet} tone="success"
                value={<span className="text-success">{money(data.summary.total_paid)}</span>}
                footer={<>Due <span className={cn('font-semibold tabular-nums', data.summary.total_due > 0 ? 'text-danger' : 'text-ink-2')}>{money(data.summary.total_due)}</span></>} />
              <StatCard label="Discount given" value={money(data.summary.total_discount)} icon={Tag} tone="neutral" />
            </div>

            {/* Comparison strip */}
            <div className="rounded-xl border border-line bg-soft px-4 py-3 text-[13px] text-muted flex flex-wrap items-center gap-x-6 gap-y-1.5">
              <span className="inline-flex items-center gap-2 font-medium text-ink">
                <History className="w-4 h-4 text-faint" /> Previous period
              </span>
              <span className="text-ink-2">{formatDate(data.comparison.prev_from)} – {formatDate(data.comparison.prev_to)}</span>
              <span>Sales <span className="font-semibold text-ink tabular-nums">{money(data.comparison.prev_sales)}</span></span>
              <span>Profit <span className="font-semibold text-ink tabular-nums">{money(data.comparison.prev_profit)}</span></span>
              <span>Invoices <span className="font-semibold text-ink tabular-nums">{data.comparison.prev_invoice_count}</span></span>
            </div>

            {/* Trend chart + sales breakdown */}
            <div className="grid lg:grid-cols-3 gap-5">
            {chartData.length > 0 && (
              <Card className="min-w-0 lg:col-span-2">
                <CardHeader
                  title="Sales & profit trend"
                  description={`${groupLabel} totals for the selected range`}
                  actions={
                    <Segmented
                      size="sm"
                      value={chartKind}
                      onChange={setChartType}
                      options={[{ value: 'bar', label: 'Bar', icon: ChartColumn }, { value: 'line', label: 'Line', icon: ChartLine }, { value: 'area', label: 'Area', icon: ChartArea }]}
                    />
                  }
                />
                <div key={chartKind} className="tf-fade-in">
                  {chartData.length === 1 && chartType !== 'bar' && (
                    <p className="-mt-2 mb-3 text-xs text-muted">Only one period in this range — showing bars. Pick a wider range to see a line.</p>
                  )}
                  <ResponsiveContainer width="100%" height={300}>
                    {chartKind === 'bar' ? (
                      <BarChart data={chartData} margin={{ top: 8, right: 8, left: -4, bottom: 0 }} barCategoryGap="24%" barGap={3}>
                        <CartesianGrid {...chartStyle.grid} />
                        <XAxis dataKey="label" {...axisProps} minTickGap={12} />
                        <YAxis {...axisProps} width={52} tickFormatter={v => compactMoney(Number(v))} />
                        <Tooltip cursor={{ fill: theme.subtle }} content={(p) => <ChartTooltip {...(p as object)} />} />
                        {prevAvg != null && (
                          <ReferenceLine y={prevAvg} stroke={theme.faint} strokeDasharray="5 5"
                            label={{ value: 'Prev. period avg', position: 'insideTopRight', fill: theme.muted, fontSize: 11 }} />
                        )}
                        <Bar dataKey="sales" name="Sales" fill={theme.primary} radius={[6, 6, 0, 0]} maxBarSize={chartData.length < 2 ? 72 : 32} animationDuration={700} />
                        <Bar dataKey="profit" name="Gross profit" fill={theme.profit} radius={[6, 6, 0, 0]} maxBarSize={chartData.length < 2 ? 72 : 32} animationDuration={700} />
                      </BarChart>
                    ) : (
                      <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -4, bottom: 0 }}>
                        <defs>
                          <linearGradient id="rpSalesFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={theme.primary} stopOpacity={0.24} />
                            <stop offset="100%" stopColor={theme.primary} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid {...chartStyle.grid} />
                        <XAxis dataKey="label" {...axisProps} minTickGap={16} />
                        <YAxis {...axisProps} width={52} tickFormatter={v => compactMoney(Number(v))} />
                        <Tooltip
                          cursor={{ stroke: theme.lineStrong, strokeDasharray: '4 4' }}
                          content={(p) => <ChartTooltip {...(p as object)} colors={{ sales: theme.primary, profit: theme.profit }} />}
                        />
                        {prevAvg != null && (
                          <ReferenceLine y={prevAvg} stroke={theme.faint} strokeDasharray="5 5"
                            label={{ value: 'Prev. period avg', position: 'insideTopRight', fill: theme.muted, fontSize: 11 }} />
                        )}
                        <Area
                          type="monotone" dataKey="sales" name="Sales"
                          stroke={theme.primary} strokeWidth={2.5} fill={chartKind === 'area' ? "url(#rpSalesFill)" : "none"}
                          dot={chartKind === 'line' && chartData.length <= 14 ? { r: 3.5, fill: theme.surface, stroke: theme.primary, strokeWidth: 2 } : false} activeDot={{ r: 5, fill: theme.primary, stroke: theme.surface, strokeWidth: 2 }}
                          animationDuration={700}
                        />
                        <Area
                          type="monotone" dataKey="profit" name="Gross profit"
                          stroke={theme.profit} strokeWidth={2} fill="none"
                          dot={chartKind === 'line' && chartData.length <= 14 ? { r: 3.5, fill: theme.surface, stroke: theme.profit, strokeWidth: 2 } : false} activeDot={{ r: 5, fill: theme.profit, stroke: theme.surface, strokeWidth: 2 }}
                          animationDuration={700}
                        />
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                  <div className="mt-3 flex items-center gap-4 flex-wrap text-xs text-muted">
                    <LegendDot color={theme.primary} label="Sales" />
                    <LegendDot color={theme.profit} label="Gross profit" />
                    {prevAvg != null && <LegendDot dashed color={theme.faint} label="Previous period (avg)" />}
                  </div>
                </div>
              </Card>
            )}

            {/* Sales breakdown donut */}
            <Card className={cn('min-w-0', chartData.length === 0 && 'lg:col-span-3')}>
              <CardHeader title="Sales breakdown" description="Cost of goods vs gross profit" />
              {data.summary.total_sales === 0 ? (
                <EmptyState icon={PieIcon} title="No data" compact />
              ) : (
                <>
                  <DonutChart stacked={chartData.length > 0} size={176} centerLabel="Sales" data={salesDonut} />
                  <div className="mt-5 pt-4 border-t border-line-soft flex items-center justify-between text-[13px]">
                    <span className="text-muted">Gross margin</span>
                    <span className={cn('font-semibold tabular-nums', data.summary.gross_profit >= 0 ? 'text-success' : 'text-danger')}>
                      {(data.summary.gross_margin_pct || 0).toFixed(1)}%
                    </span>
                  </div>
                </>
              )}
            </Card>
            </div>

            {/* Payment Method + Status */}
            <div className="grid lg:grid-cols-2 gap-5">
              <Card className="min-w-0">
                <CardHeader title="Payment methods" description="Share of total sales" />
                {data.payment_wise?.length === 0 ? (
                  <EmptyState icon={CreditCard} title="No data" compact />
                ) : (
                  <DonutChart
                    size={168}
                    centerLabel="Total"
                    data={data.payment_wise.map(pw => ({ name: `${pw.payment_method} · ${pw.count} txn`, value: Number(pw.total) || 0 }))}
                  />
                )}
              </Card>

              <Card className="min-w-0">
                <CardHeader title="Payment status" description="Invoices by payment state" />
                {data.status_wise?.length === 0 ? (
                  <EmptyState icon={Receipt} title="No data" compact />
                ) : (
                  <div className="space-y-4">
                    {data.status_wise.map((sw, i) => {
                      const share = data.summary.total_sales > 0 ? (sw.total / data.summary.total_sales) * 100 : 0;
                      const bar = sw.payment_status === 'paid' ? 'bg-success' : sw.payment_status === 'partial' ? 'bg-warning' : sw.payment_status === 'due' ? 'bg-danger' : 'bg-faint';
                      return (
                        <div key={i}>
                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <StatusBadge status={sw.payment_status} />
                              <span className="text-xs text-muted tabular-nums">{sw.count} invoice{sw.count !== 1 ? 's' : ''}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-sm font-semibold text-ink tabular-nums">{money(sw.total)}</span>
                              {sw.due_amount > 0 && (
                                <span className="ml-2 text-xs text-danger font-medium tabular-nums">Due {money(sw.due_amount)}</span>
                              )}
                            </div>
                          </div>
                          <div className="h-2 mt-2 bg-subtle rounded-full overflow-hidden">
                            <div className={cn('h-full rounded-full transition-all duration-700 ease-out', bar)} style={{ width: `${Math.min(100, share)}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* Best Sellers + Category */}
            <div className="grid lg:grid-cols-2 gap-5">
              <Card padding="none" className="min-w-0">
                <CardHeader bordered title="Best sellers" description="Top 50 by units sold" />
                {data.best_selling?.length === 0 ? (
                  <EmptyState icon={Package} title="No data" compact />
                ) : (
                  <>
                    <div className="px-5 pt-4 tf-fade-in">
                      <ResponsiveContainer width="100%" height={180}>
                        <BarChart data={topSellerChart} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
                          <CartesianGrid {...chartStyle.grid} />
                          <XAxis dataKey="label" {...axisProps} interval={0} tick={false} height={4} />
                          <YAxis {...axisProps} width={44} allowDecimals={false} />
                          <Tooltip
                            cursor={{ fill: theme.subtle }}
                            content={(p) => <ChartTooltip {...(p as object)} format={n => `${n} units`} />}
                          />
                          <Bar dataKey="units" name="Units sold" fill={theme.primary} radius={[6, 6, 0, 0]} maxBarSize={32} animationDuration={700} />
                        </BarChart>
                      </ResponsiveContainer>
                      <p className="text-xs text-muted text-center mt-1 mb-3">Top {topSellerChart.length} products · hover a bar for details</p>
                    </div>
                    <div className="max-h-96 overflow-y-auto rounded-b-2xl border-t border-line-soft">
                    <TableWrap flush>
                      <THead sticky>
                        <Th>Product</Th>
                        <Th>Size</Th>
                        <Th align="right">Qty</Th>
                        <Th align="right">Revenue</Th>
                        <Th align="right">Profit</Th>
                      </THead>
                      <TBody>
                        {data.best_selling.map((p, i) => (
                          <Tr key={i}>
                            <Td>
                              <p className="font-medium text-ink truncate max-w-40">{p.name}</p>
                              <p className="text-xs text-muted font-mono">{p.sku}</p>
                            </Td>
                            <Td className="text-muted">{p.size || '—'}</Td>
                            <Td align="right" className="font-semibold text-ink tabular-nums">{Number(p.units_sold)}</Td>
                            <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(p.revenue)}</Td>
                            <Td align="right" className="font-medium text-success tabular-nums whitespace-nowrap">{money(p.profit)}</Td>
                          </Tr>
                        ))}
                      </TBody>
                    </TableWrap>
                    </div>
                  </>
                )}
              </Card>

              <Card className="min-w-0">
                <CardHeader title="Category-wise sales" description="Revenue share by category" />
                {data.category_wise?.length === 0 ? (
                  <EmptyState icon={Boxes} title="No data" compact />
                ) : (
                  <div className="divide-y divide-line-soft max-h-96 overflow-y-auto pr-1">
                    {data.category_wise.map((c, i) => {
                      const pct = data.summary.total_sales > 0 ? (c.revenue / data.summary.total_sales) * 100 : 0;
                      return (
                        <ShareRow
                          key={i}
                          title={c.category}
                          meta={<>{Number(c.units_sold)} units · profit {money(c.profit)}</>}
                          value={money(c.revenue)}
                          sub={`${pct.toFixed(1)}%`}
                          pct={pct}
                        />
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* Top customers */}
            {data.top_customers?.length > 0 && (
              <Card padding="none">
                <CardHeader bordered title="Top customers" description={`${data.top_customers.length} customers by amount spent`} />
                <TableWrap flush>
                  <THead>
                    <Th>Customer</Th>
                    <Th>Phone</Th>
                    <Th align="right">Invoices</Th>
                    <Th align="right">Spent</Th>
                    <Th align="right">Profit</Th>
                  </THead>
                  <TBody>
                    {data.top_customers.map((c, i) => (
                      <Tr key={i}>
                        <Td className="font-medium text-ink whitespace-nowrap">{c.customer_name || '—'}</Td>
                        <Td className="text-muted font-mono text-xs whitespace-nowrap">{c.customer_phone || '—'}</Td>
                        <Td align="right" className="tabular-nums">{Number(c.invoice_count)}</Td>
                        <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(c.total_spent)}</Td>
                        <Td align="right" className="font-medium text-success tabular-nums whitespace-nowrap">{money(c.total_profit)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </TableWrap>
              </Card>
            )}

            {/* Invoices */}
            {sortedInvoices.length > 0 && (
              <Card padding="none">
                <CardHeader
                  bordered
                  title="Invoice list"
                  description={`${sortedInvoices.length} invoice${sortedInvoices.length !== 1 ? 's' : ''} in range`}
                  actions={
                    <div className="w-44">
                      <Select value={sortBy} onChange={setSortBy} options={SORT_FIELDS} searchable={false} compact />
                    </div>
                  }
                />
                <TableWrap flush>
                  <THead>
                    <Th>Invoice</Th>
                    <Th>Date</Th>
                    <Th>Customer</Th>
                    <Th align="right">Items</Th>
                    <Th align="right">Total</Th>
                    <Th align="right">Paid</Th>
                    <Th align="right">Due</Th>
                    <Th align="right">Profit</Th>
                    <Th>Method</Th>
                    <Th>Status</Th>
                  </THead>
                  <TBody>
                    {sortedInvoices.map(inv => (
                      <Tr key={inv.id}>
                        <Td className="font-mono text-xs font-semibold text-primary whitespace-nowrap">{inv.invoice_no}</Td>
                        <Td className="text-muted whitespace-nowrap">{formatDate(inv.date)}</Td>
                        <Td>
                          <p className="font-medium text-ink truncate max-w-40">{inv.customer_name || 'Walk-in'}</p>
                          {inv.customer_phone && <p className="text-xs text-muted font-mono">{inv.customer_phone}</p>}
                        </Td>
                        <Td align="right" className="tabular-nums">{inv.items?.length ?? 0}</Td>
                        <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(inv.total)}</Td>
                        <Td align="right" className="text-success tabular-nums whitespace-nowrap">{money(inv.amount_paid)}</Td>
                        <Td align="right" className={cn('tabular-nums whitespace-nowrap', Number(inv.amount_due) > 0 ? 'text-danger' : 'text-muted')}>{money(inv.amount_due)}</Td>
                        <Td align="right" className="font-medium text-ink tabular-nums whitespace-nowrap">{money(inv.gross_profit)}</Td>
                        <Td className="text-muted capitalize">{inv.payment_method}</Td>
                        <Td><StatusBadge status={inv.payment_status} /></Td>
                      </Tr>
                    ))}
                  </TBody>
                </TableWrap>
              </Card>
            )}

            {sortedInvoices.length === 0 && !loading && (
              <Card>
                <EmptyState
                  icon={TrendingUp}
                  title="No invoices match the current filters"
                  description="Try widening the date range or clearing filters."
                  action={hasActiveFilters ? <Button variant="secondary" size="sm" icon={RotateCcw} onClick={resetFilters}>Reset filters</Button> : undefined}
                />
              </Card>
            )}
          </div>
        )}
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

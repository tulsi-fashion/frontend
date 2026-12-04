'use client';
import { useEffect, useMemo, useState, useCallback } from 'react';
import { RefreshCw, Eye, Pencil, X, ChevronLeft, ChevronRight, ReceiptText, IndianRupee, AlertCircle, Plus } from 'lucide-react';
import { api } from '../../../lib/api';
import { useBillScan } from '../../../lib/billScan';
import { money, formatDate, today, cn } from '../../../lib/utils';
import { Sale } from '../../../types';
import {
  PageHeader, PageBody, ButtonLink, IconButton, Button, SearchInput, Card, Badge, StatusBadge, StatCard,
  EmptyState, SkeletonRows, RefreshBar, Chip, Select, Tabs, DatePicker, TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';
import { useLoadPhase, useOnChange } from '../../../lib/hooks';

const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const monthStart = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10); };
const DATE_PRESETS: { label: string; from: () => string }[] = [
  { label: 'Today', from: () => today() },
  { label: 'Last 7 days', from: () => daysAgo(7) },
  { label: 'Last 30 days', from: () => daysAgo(30) },
  { label: 'This month', from: () => monthStart() },
];

const PAYMENT_STATUSES = [
  { value: '', label: 'All bills' },
  { value: 'paid', label: 'Paid' },
  { value: 'partial', label: 'Partial' },
  { value: 'due', label: 'Due' },
];

export default function BillsHistoryPage() {
  const [bills, setBills] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [limit, setLimit] = useState(10);

  // Filters
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [scannedId, setScannedId] = useState<string | null>(null);

  // Scanned a POS receipt → clear filters, search that invoice and highlight it
  useBillScan(bill => {
    setFrom('');
    setTo('');
    setPaymentStatus('');
    setSearch(bill.invoice_no);
    setScannedId(bill.id);
    showToast(`Found bill ${bill.invoice_no}`);
  });

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (paymentStatus) params.set('payment_status', paymentStatus);
    params.set('page', String(page));
    params.set('limit', String(limit));
    return params.toString();
  }, [search, from, to, paymentStatus, page, limit]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/sales?${query}`);
      const data = res?.success?.data;
      setBills(Array.isArray(data?.sales) ? data.sales : []);
      setTotal(Number(data?.total) || 0);
      setTotalPages(Number(data?.totalPages) || 1);
    } catch {
      showToast('Failed to load bills', 'error');
    } finally {
      setLoading(false);
    }
  }, [query]);

  // Debounce search; reset page on filter change
  useOnChange(`${search}|${from}|${to}|${paymentStatus}|${limit}`, () => setPage(1));
  const { initialLoading, refreshing } = useLoadPhase(loading);
  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  function clearFilters() {
    setSearch('');
    setFrom('');
    setTo('');
    setPaymentStatus('');
  }

  const activeFilterCount = [search.trim(), from, to, paymentStatus].filter(Boolean).length;

  const totalRevenue = bills.reduce((s, b) => s + Number(b.total || 0), 0);
  const totalDue = bills.reduce((s, b) => s + Number(b.amount_due || 0), 0);

  const pageItems = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter(n => n === 1 || n === totalPages || Math.abs(n - page) <= 1)
    .reduce<(number | 'dots')[]>((acc, n, i, arr) => {
      if (i > 0 && n - (arr[i - 1] as number) > 1) acc.push('dots');
      acc.push(n);
      return acc;
    }, []);

  return (
    <div>
      <PageHeader
        title="Bill history"
        subtitle="Search, filter and open past bills"
        actions={<ButtonLink href="/billing" icon={Plus}>New bill</ButtonLink>}
      />

      <PageBody>
        {/* Quick stats */}
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-3">
          <StatCard label="Bills in view" icon={ReceiptText} tone="neutral" loading={initialLoading} value={<>{bills.length} <span className="text-base font-medium text-muted">/ {total}</span></>} />
          <StatCard label="Revenue in view" icon={IndianRupee} tone="success" loading={initialLoading} value={money(totalRevenue)} />
          <StatCard
            label="Due in view"
            icon={AlertCircle}
            tone={totalDue > 0 ? 'danger' : 'neutral'}
            loading={initialLoading}
            value={<span className={cn('transition-colors', totalDue > 0 && 'text-danger')}>{money(totalDue)}</span>}
          />
        </div>

        <Card padding="none" className="relative">
          <RefreshBar active={refreshing} />
          {/* Status tabs */}
          <div className="px-5 pt-3">
            <Tabs value={paymentStatus} onChange={setPaymentStatus} options={PAYMENT_STATUSES} />
          </div>

          {/* Toolbar */}
          <div className="p-4 border-b border-line-soft space-y-3">
            <div className="flex items-center gap-2 flex-wrap">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search invoice no, customer or phone…"
                inputSize="sm"
                wrapperClassName="flex-1 min-w-[220px]"
              />
              <DatePicker value={from} onChange={v => setFrom(v)} placeholder="From date" clearable compact className="w-[150px]" />
              <DatePicker value={to} onChange={v => setTo(v)} placeholder="To date" clearable compact className="w-[150px]" />
              {activeFilterCount > 0 && (
                <Button size="sm" variant="ghost" icon={X} onClick={clearFilters} className="tf-fade-in">
                  Clear{activeFilterCount > 1 ? ` (${activeFilterCount})` : ''}
                </Button>
              )}
              <IconButton icon={RefreshCw} label="Refresh" variant="secondary" onClick={load} className={cn(loading && '[&_svg]:animate-spin')} />
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">
              {DATE_PRESETS.map(p => {
                const active = !!from && from === p.from() && to === today();
                return (
                  <Chip key={p.label} active={active} onClick={() => { setFrom(p.from()); setTo(today()); }}>
                    {p.label}
                  </Chip>
                );
              })}
            </div>
          </div>

          {/* Table */}
          <div className={cn('transition-opacity duration-200', refreshing && 'opacity-60')}>
          {initialLoading ? (
            <div className="p-4">
              <SkeletonRows rows={6} />
            </div>
          ) : bills.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title="No bills found"
              description={activeFilterCount > 0 ? 'Nothing matches the current filters.' : 'Bills you create will show up here.'}
              action={activeFilterCount > 0 ? <Button variant="secondary" size="sm" icon={X} onClick={clearFilters}>Clear filters</Button> : undefined}
            />
          ) : (
            <>
            {/* Phone: card list */}
            <ul className="sm:hidden divide-y divide-line-soft tf-fade-in">
              {bills.map((b, i) => (
                <li key={b.id} className={cn('px-4 py-3.5 tf-list-in transition-colors', b.id === scannedId && 'bg-primary-soft')} style={{ animationDelay: `${Math.min(i, 12) * 20}ms` }}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-[13px] font-semibold text-primary">{b.invoice_no}</span>
                        {Number(b.edit_count) > 0 && <Badge tone="warning">Edited</Badge>}
                      </div>
                      <p className="text-sm font-medium text-ink mt-1 truncate">{b.customer_name || '—'}</p>
                      <p className="text-xs text-muted mt-0.5 tabular-nums">
                        {formatDate(b.date)}{b.customer_phone ? ` · +91 ${b.customer_phone}` : ''}
                        {Array.isArray(b.items) ? ` · ${b.items.length} item${b.items.length !== 1 ? 's' : ''}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[15px] font-semibold text-ink tabular-nums">{money(b.total)}</p>
                      <div className="mt-1"><StatusBadge status={b.payment_status} /></div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 mt-3">
                    <p className="text-xs text-muted tabular-nums">
                      Paid <span className="text-success font-medium">{money(b.amount_paid)}</span>
                      {Number(b.amount_due) > 0 && <> · Due <span className="text-danger font-semibold">{money(b.amount_due)}</span></>}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <ButtonLink href={`/bills/${b.id}`} size="xs" variant="soft" icon={Eye}>View</ButtonLink>
                      <ButtonLink href={`/bills/${b.id}/edit`} size="xs" variant="secondary" icon={Pencil}>Edit</ButtonLink>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Tablet / desktop: table */}
            <TableWrap flush className="hidden sm:block tf-fade-in">
              <THead>
                <Th>Invoice</Th>
                <Th>Date</Th>
                <Th>Customer</Th>
                <Th>Phone</Th>
                <Th align="center">Items</Th>
                <Th align="right">Total</Th>
                <Th align="right">Paid</Th>
                <Th align="right">Due</Th>
                <Th>Status</Th>
                <Th align="right"><span className="sr-only">Actions</span></Th>
              </THead>
              <TBody>
                {bills.map((b, i) => (
                  <Tr key={b.id} selected={b.id === scannedId} className="tf-list-in" style={{ animationDelay: `${Math.min(i, 12) * 20}ms` }}>
                    <Td className="whitespace-nowrap">
                      <span className="font-mono text-[13px] font-semibold text-primary">{b.invoice_no}</span>
                      {Number(b.edit_count) > 0 && (
                        <span title={`Edited ${b.edit_count} time(s)`} className="ml-2 align-middle">
                          <Badge tone="warning">Edited</Badge>
                        </span>
                      )}
                    </Td>
                    <Td className="whitespace-nowrap text-muted">{formatDate(b.date)}</Td>
                    <Td className="font-medium text-ink whitespace-nowrap">{b.customer_name || '—'}</Td>
                    <Td className="whitespace-nowrap text-muted tabular-nums">{b.customer_phone ? `+91 ${b.customer_phone}` : '—'}</Td>
                    <Td align="center" className="tabular-nums text-muted">{Array.isArray(b.items) ? b.items.length : '—'}</Td>
                    <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(b.total)}</Td>
                    <Td align="right" className="text-success tabular-nums whitespace-nowrap">{money(b.amount_paid)}</Td>
                    <Td align="right" className={cn('tabular-nums whitespace-nowrap', Number(b.amount_due) > 0 ? 'font-semibold text-danger' : 'text-faint')}>{money(b.amount_due)}</Td>
                    <Td><StatusBadge status={b.payment_status} /></Td>
                    <Td align="right">
                      <div className="flex items-center justify-end gap-1.5">
                        <ButtonLink href={`/bills/${b.id}`} size="xs" variant="soft" icon={Eye}>View</ButtonLink>
                        <ButtonLink href={`/bills/${b.id}/edit`} size="xs" variant="secondary" icon={Pencil}>Edit</ButtonLink>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </TableWrap>
            </>
          )}

          </div>

          {/* Pagination */}
          {!initialLoading && total > 0 && (
            <div className="flex items-center justify-between flex-wrap gap-3 px-5 py-3 border-t border-line-soft bg-soft rounded-b-2xl text-sm">
              <span className="text-xs text-muted">
                Showing <span className="font-semibold text-ink tabular-nums">{Math.min((page - 1) * limit + 1, total)}–{Math.min(page * limit, total)}</span>
                {' '}of <span className="font-semibold text-ink tabular-nums">{total}</span>
              </span>
              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-1">
                  <IconButton icon={ChevronLeft} label="Previous page" size="sm" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} />
                  {pageItems.map((n, i) =>
                    n === 'dots' ? (
                      <span key={`d${i}`} className="px-1 text-xs text-faint">…</span>
                    ) : (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setPage(n)}
                        aria-current={page === n ? 'page' : undefined}
                        className={cn(
                          'min-w-7 h-7 px-1.5 rounded-lg text-xs font-semibold tabular-nums transition-all duration-150 active:scale-90',
                          page === n ? 'bg-primary text-white shadow-sm' : 'text-muted hover:bg-subtle hover:text-ink',
                        )}
                      >
                        {n}
                      </button>
                    ),
                  )}
                  <IconButton icon={ChevronRight} label="Next page" size="sm" disabled={page >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} />
                </div>
                <div className="flex items-center gap-2 text-xs text-muted">
                  <span className="whitespace-nowrap">Rows per page</span>
                  <Select
                    value={String(limit)}
                    onChange={v => setLimit(Number(v))}
                    options={[10, 25, 50, 100].map(n => ({ value: String(n), label: String(n) }))}
                    searchable={false}
                    compact
                    className="w-20"
                  />
                </div>
              </div>
            </div>
          )}
        </Card>
      </PageBody>
    </div>
  );
}

'use client';
import { useEffect, useState, useCallback } from 'react';
import {
  RefreshCw, MessageCircle, ChevronDown, ChevronLeft, ChevronRight, Phone, FileText, Clock, AlertCircle, Wallet, Users, IndianRupee, ReceiptText,
} from 'lucide-react';
import { api } from '../../../lib/api';
import { money, formatDate, today, cn } from '../../../lib/utils';
import {
  PageHeader, PageBody, Card, Button, IconButton, Input, SearchInput, Field, FormGrid, StatCard, Badge,
  Segmented, EmptyState, Skeleton, RefreshBar, Modal, Select, DatePicker, TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';
import { useLoadPhase, useOnChange } from '../../../lib/hooks';

function initials(name: string) {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Thin paid-vs-total progress bar. */
function PaidBar({ paid, total }: { paid: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.max(0, (paid / total) * 100)) : 0;
  return (
    <div className="h-1.5 w-full rounded-full bg-subtle overflow-hidden">
      <div
        className={cn('h-full rounded-full transition-[width] duration-500 ease-out', pct >= 100 ? 'bg-success' : 'bg-warning')}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer'];

interface BillItem { id: string; name: string; sku: string; size: string; qty: number; price: number; line_total: number; }
interface Settlement { id: string; amount: number; date: string; created_at: string; notes?: string; }
interface Bill {
  id: string; sale_id: string; invoice_no: string; date: string;
  bill_total: number; amount_paid: number; amount_due: number;
  status: 'open' | 'settled'; payment_method?: string;
  items: BillItem[]; items_count: number; settlements: Settlement[];
}
interface CustomerGroup {
  customer_id: string | null;
  customer_name: string;
  customer_phone: string | null;
  total_due: number;
  open_bills: number;
  bills_count: number;
  bills: Bill[];
}

function fmtDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function PartialPaymentsPage() {
  const [groups, setGroups] = useState<CustomerGroup[]>([]);
  const [totalOpenDue, setTotalOpenDue] = useState(0);
  const [totalEverPaidServer, setTotalEverPaidServer] = useState(0);
  const [totalBillsServer, setTotalBillsServer] = useState(0);
  const [openBillsCountServer, setOpenBillsCountServer] = useState(0);
  const [settledBillsCountServer, setSettledBillsCountServer] = useState(0);
  const [customersTotal, setCustomersTotal] = useState(0);
  const [totalPagesServer, setTotalPagesServer] = useState(1);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'settled'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [settling, setSettling] = useState<Bill | null>(null);
  const [settleCustomer, setSettleCustomer] = useState<CustomerGroup | null>(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState('Cash');
  const [settleDate, setSettleDate] = useState(today());
  const [settleNotes, setSettleNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      params.set('page', String(page));
      params.set('limit', String(pageSize));
      const res = await api.get(`/api/partial-payments/by-customer?${params.toString()}`);
      const data = res?.success?.data;
      setGroups(Array.isArray(data?.customers) ? data.customers : []);
      setTotalOpenDue(Number(data?.total_open_due) || 0);
      setTotalEverPaidServer(Number(data?.total_ever_paid) || 0);
      setTotalBillsServer(Number(data?.total_bills) || 0);
      setOpenBillsCountServer(Number(data?.open_bills_count) || 0);
      setSettledBillsCountServer(Number(data?.settled_bills_count) || 0);
      setCustomersTotal(Number(data?.total) || 0);
      setTotalPagesServer(Number(data?.totalPages) || 1);
    } catch {
      showToast('Failed to load dues', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, page, pageSize]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  useOnChange(`${search}|${statusFilter}|${pageSize}`, () => setPage(1));
  const { initialLoading, refreshing } = useLoadPhase(loading);

  function keyOf(g: CustomerGroup) { return g.customer_id || g.customer_phone || g.customer_name; }

  function toggleGroup(g: CustomerGroup) {
    const k = keyOf(g);
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k); else next.add(k);
      return next;
    });
  }

  function openSettle(bill: Bill, customer: CustomerGroup) {
    setSettling(bill);
    setSettleCustomer(customer);
    setSettleAmount(String(bill.amount_due.toFixed(2)));
    setSettleMethod('Cash');
    setSettleDate(today());
    setSettleNotes('');
  }

  async function handleSettle() {
    if (!settling) return;
    const amt = Number(settleAmount);
    if (!amt || amt <= 0) { showToast('Enter a valid amount', 'error'); return; }
    if (amt > settling.amount_due) {
      showToast(`Cannot pay more than remaining due of ${money(settling.amount_due)}`, 'error');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post(`/api/partial-payments/${settling.id}/settle`, {
        amount: amt,
        payment_method: settleMethod,
        date: settleDate,
        notes: settleNotes || undefined,
      });
      if (res?.error) {
        showToast(res.error.message || 'Failed to settle', 'error');
        return;
      }
      showToast('Payment recorded');
      setSettling(null);
      setSettleCustomer(null);
      await load();
    } catch {
      showToast('Failed to settle payment', 'error');
    } finally {
      setSaving(false);
    }
  }

  function sendWhatsApp(c: CustomerGroup) {
    const phone = c.customer_phone?.replace(/\D/g, '');
    if (!phone) { showToast('No phone number', 'error'); return; }
    if (!c.customer_id) { showToast('Customer link unavailable', 'error'); return; }
    const origin = window.location.origin;
    const openBills = c.bills.filter(b => b.status === 'open');
    const lines = openBills.map(b =>
`*Date:* ${formatDate(b.date)}
*Invoice:* ${b.invoice_no}

*View your bill:*
${origin}/invoice/${encodeURIComponent(b.invoice_no)}/${c.customer_id}`
    ).join('\n\n━━━━━━━━━━━━━━━━\n\n');
    const msg =
`*Tulshi Fashion*
━━━━━━━━━━━━━━━━
Hi ${c.customer_name || 'there'}

A gentle reminder about your pending balance.

${lines}

━━━━━━━━━━━━━━━━
Kindly settle at your earliest convenience. Thank You!`;
    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  }

  const settleRemainingPreview = settling ? Math.max(0, settling.amount_due - (Number(settleAmount) || 0)) : 0;

  // Filter groups by status: a group matches "open" if it has any open bills,
  // "settled" if ALL its bills are settled (i.e. historical only).
  const filteredGroups = groups
    .map(g => {
      if (statusFilter === 'all') return g;
      const bills = g.bills.filter(b => b.status === statusFilter);
      if (bills.length === 0) return null;
      return { ...g, bills, bills_count: bills.length, open_bills: bills.filter(b => b.status === 'open').length };
    })
    .filter(Boolean) as CustomerGroup[];

  // Server-computed aggregates (always reflect the full filtered set, regardless of page)
  const totalEverPaid = totalEverPaidServer;
  const totalBills = totalBillsServer;
  const openBillsCount = openBillsCountServer;
  const settledBillsCount = settledBillsCountServer;

  const totalPages = Math.max(1, totalPagesServer);
  const safePage = Math.min(page, totalPages);
  const pagedGroups = filteredGroups;


  // keep the settle dialog's content on screen while its close animation plays
  const [lastSettle, setLastSettle] = useState<{ bill: Bill; customer: CustomerGroup } | null>(null);
  if (settling && settleCustomer && (lastSettle?.bill !== settling || lastSettle?.customer !== settleCustomer)) {
    setLastSettle({ bill: settling, customer: settleCustomer });
  }
  const settleShown = settling && settleCustomer ? { bill: settling, customer: settleCustomer } : lastSettle;
  const closeSettle = () => { setSettling(null); setSettleCustomer(null); };

  const pageNumbers = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter(n => n === 1 || n === totalPages || Math.abs(n - safePage) <= 1)
    .reduce<(number | 'dots')[]>((acc, n, i, arr) => {
      if (i > 0 && n - (arr[i - 1] as number) > 1) acc.push('dots');
      acc.push(n);
      return acc;
    }, []);

  return (
    <div>
      <PageHeader
        title="Dues & payments"
        subtitle="Customers with pending balances and their payment history"
        actions={<Button variant="secondary" icon={RefreshCw} onClick={load}>Refresh</Button>}
      />

      <PageBody>
        {/* Summary */}
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-3">
          <StatCard
            label="Open dues"
            value={money(totalOpenDue)}
            icon={AlertCircle}
            tone="danger"
            footer={`${openBillsCount} open bill${openBillsCount !== 1 ? 's' : ''}`}
            loading={initialLoading}
          />
          <StatCard
            label="Total paid (history)"
            value={money(totalEverPaid)}
            icon={Wallet}
            tone="success"
            footer={`${settledBillsCount} settled bill${settledBillsCount !== 1 ? 's' : ''}`}
            loading={initialLoading}
          />
          <StatCard
            label="Customers with history"
            value={customersTotal}
            icon={Users}
            tone="neutral"
            footer={`${totalBills} bill${totalBills !== 1 ? 's' : ''} total`}
            loading={initialLoading}
          />
        </div>

        <Card padding="none" className="relative">
          <RefreshBar active={refreshing} />
          {/* Toolbar */}
          <div className="flex items-center gap-3 flex-wrap px-4 sm:px-5 py-4 border-b border-line-soft">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search customer, phone or invoice…"
              wrapperClassName="flex-1 min-w-[200px]"
            />
            <Segmented
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: 'all', label: 'All' },
                { value: 'open', label: 'Open' },
                { value: 'settled', label: 'Settled' },
              ]}
            />
          </div>

          {/* Customer groups */}
          <div className={cn('transition-opacity duration-200', refreshing && 'opacity-60')}>
          {initialLoading ? (
            <div className="divide-y divide-line-soft">
              {[0, 1, 2, 3].map(i => (
                <div key={i} className="flex items-center gap-4 px-4 sm:px-5 py-4">
                  <Skeleton className="w-10 h-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-56" />
                  </div>
                  <Skeleton className="h-6 w-24" />
                </div>
              ))}
            </div>
          ) : filteredGroups.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title={`No ${statusFilter !== 'all' ? statusFilter + ' ' : ''}dues found`}
              description={search ? 'Try a different name, phone or invoice number.' : 'Bills with a pending balance show up here.'}
            />
          ) : (
            <div className="divide-y divide-line-soft">
              {pagedGroups.map(g => {
                const k = keyOf(g);
                const isOpen = expanded.has(k);
                const openDue = g.bills.filter(b => b.status === 'open').reduce((s, b) => s + b.amount_due, 0);
                const paidInView = g.bills.reduce((s, b) => s + b.amount_paid, 0);
                return (
                  <div key={k} className="tf-list-in">
                    {/* Group header */}
                    <button
                      onClick={() => toggleGroup(g)}
                      aria-expanded={isOpen}
                      className={cn('w-full flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-4 text-left transition-colors', isOpen ? 'bg-soft' : 'hover:bg-soft')}
                    >
                      <span
                        className={cn(
                          'w-10 h-10 rounded-full flex items-center justify-center text-[13px] font-semibold shrink-0 transition-colors',
                          openDue > 0 ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success',
                        )}
                      >
                        {initials(g.customer_name || 'Walk-in')}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="text-[15px] font-semibold text-ink truncate">{g.customer_name || 'Walk-in'}</p>
                          {g.open_bills > 0 && <Badge tone="danger">{g.open_bills} open</Badge>}
                        </div>
                        <div className="flex items-center gap-x-3 gap-y-0.5 mt-0.5 text-xs text-muted flex-wrap">
                          {g.customer_phone && (
                            <span className="inline-flex items-center gap-1 tabular-nums"><Phone className="w-3 h-3" />+91 {g.customer_phone}</span>
                          )}
                          <span>{g.bills_count} bill{g.bills_count !== 1 ? 's' : ''}</span>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        {openDue > 0 ? (
                          <>
                            <p className="text-xs text-muted">Open due</p>
                            <p className="text-base sm:text-lg font-bold tabular-nums text-danger">{money(openDue)}</p>
                          </>
                        ) : (
                          <>
                            <p className="text-xs text-muted">Total paid</p>
                            <p className="text-base sm:text-lg font-bold tabular-nums text-success">{money(paidInView)}</p>
                            <p className="text-[11px] font-medium text-success">All settled</p>
                          </>
                        )}
                      </div>
                      <ChevronDown className={cn('w-5 h-5 text-faint shrink-0 transition-transform duration-200', isOpen && 'rotate-180 text-ink')} />
                    </button>

                    {/* Expandable bills */}
                    <div className={cn('grid transition-all duration-300 ease-out', isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
                      <div className="overflow-hidden">
                        <div className="bg-soft border-t border-line-soft px-3 sm:px-5 pt-3 pb-5 space-y-3">
                          {g.customer_phone && (
                            <div className="flex justify-end">
                              <Button
                                size="sm"
                                variant="secondary"
                                icon={MessageCircle}
                                onClick={() => sendWhatsApp(g)}
                                disabled={openDue <= 0}
                                title={openDue <= 0 ? 'No open dues to remind about' : 'Send WhatsApp reminder'}
                                className="text-[#25d366]! hover:text-[#25d366]!"
                              >
                                WhatsApp reminder for all dues
                              </Button>
                            </div>
                          )}

                          {g.bills.map(bill => (
                            <div key={bill.id} className="bg-surface border border-line rounded-xl shadow-card overflow-hidden">
                              {/* Bill header */}
                              <div className="p-4 space-y-3">
                                <div className="flex items-start justify-between gap-3 flex-wrap">
                                  <div className="flex items-start gap-3 min-w-0">
                                    <span className="w-9 h-9 rounded-lg bg-primary-soft text-primary flex items-center justify-center shrink-0">
                                      <FileText className="w-4 h-4" />
                                    </span>
                                    <div className="min-w-0">
                                      <div className="flex items-center gap-2 flex-wrap">
                                        <span className="font-mono text-sm font-semibold text-ink">{bill.invoice_no}</span>
                                        <Badge tone={bill.status === 'settled' ? 'success' : 'danger'} dot>
                                          {bill.status === 'settled' ? 'Settled' : 'Open'}
                                        </Badge>
                                      </div>
                                      <p className="text-xs text-muted mt-0.5">{formatDate(bill.date)} · {bill.items_count} items</p>
                                    </div>
                                  </div>
                                  {bill.status === 'open' && (
                                    <Button size="sm" icon={IndianRupee} onClick={() => openSettle(bill, g)}>Record payment</Button>
                                  )}
                                </div>

                                <div className="grid grid-cols-3 gap-2 text-sm">
                                  <div>
                                    <p className="text-xs text-muted">Total</p>
                                    <p className="font-semibold text-ink tabular-nums">{money(bill.bill_total)}</p>
                                  </div>
                                  <div>
                                    <p className="text-xs text-muted">Paid</p>
                                    <p className="font-semibold text-success tabular-nums">{money(bill.amount_paid)}</p>
                                  </div>
                                  <div className="text-right">
                                    <p className="text-xs text-muted">Due</p>
                                    <p className={cn('font-bold tabular-nums', bill.amount_due > 0 ? 'text-danger' : 'text-success')}>{money(bill.amount_due)}</p>
                                  </div>
                                </div>
                                <PaidBar paid={bill.amount_paid} total={bill.bill_total} />
                              </div>

                              {/* Items */}
                              {bill.items.length > 0 && (
                                <div className="border-t border-line-soft">
                                  <TableWrap flush>
                                    <THead>
                                      <Th>Item</Th>
                                      <Th>Size</Th>
                                      <Th align="right">Qty</Th>
                                      <Th align="right">Price</Th>
                                      <Th align="right">Total</Th>
                                    </THead>
                                    <TBody>
                                      {bill.items.map(it => (
                                        <Tr key={it.id}>
                                          <Td className="py-2.5 font-medium text-ink">{it.name}</Td>
                                          <Td className="py-2.5 text-muted">{it.size || '—'}</Td>
                                          <Td align="right" className="py-2.5 tabular-nums">{it.qty}</Td>
                                          <Td align="right" className="py-2.5 tabular-nums whitespace-nowrap">{money(it.price)}</Td>
                                          <Td align="right" className="py-2.5 font-semibold text-ink tabular-nums whitespace-nowrap">{money(it.line_total)}</Td>
                                        </Tr>
                                      ))}
                                    </TBody>
                                  </TableWrap>
                                </div>
                              )}

                              {/* Payment history — timeline */}
                              {bill.settlements.length > 0 && (
                                <div className="border-t border-line-soft px-4 py-3.5">
                                  <p className="text-[13px] font-medium text-ink-2 mb-2.5 flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5 text-faint" /> Payment history
                                  </p>
                                  <ol className="relative space-y-3 pl-5 before:absolute before:left-[5px] before:top-1.5 before:bottom-1.5 before:w-px before:bg-line">
                                    {bill.settlements.map((s, idx) => {
                                      const paidSoFar = bill.settlements.slice(0, idx + 1).reduce((sum, x) => sum + x.amount, 0);
                                      const remainingAfter = Math.max(0, bill.bill_total - paidSoFar);
                                      return (
                                        <li key={s.id} className="relative flex items-start justify-between gap-3 text-xs">
                                          <span className="absolute -left-5 top-1 w-[11px] h-[11px] rounded-full bg-success ring-[3px] ring-success-soft" />
                                          <div className="min-w-0">
                                            <span className="text-sm font-semibold text-success tabular-nums">+{money(s.amount)}</span>
                                            <span className="text-muted ml-2">{fmtDateTime(s.created_at)}</span>
                                            {s.notes && <p className="text-muted mt-0.5">{s.notes}</p>}
                                          </div>
                                          <span className="text-muted whitespace-nowrap">
                                            Due after <span className={cn('font-semibold tabular-nums', remainingAfter > 0 ? 'text-ink' : 'text-success')}>{money(remainingAfter)}</span>
                                          </span>
                                        </li>
                                      );
                                    })}
                                  </ol>
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          </div>

          {/* Pagination */}
          {!initialLoading && filteredGroups.length > 0 && customersTotal > 0 && (
            <div className="flex items-center justify-between flex-wrap gap-3 px-4 sm:px-5 py-3 border-t border-line-soft bg-soft rounded-b-2xl">
              <span className="text-[13px] text-muted">
                Showing <span className="font-semibold text-ink tabular-nums">{Math.min((safePage - 1) * pageSize + 1, customersTotal)}–{Math.min(safePage * pageSize, customersTotal)}</span>
                {' '}of <span className="font-semibold text-ink tabular-nums">{customersTotal}</span> customers
              </span>
              <div className="flex items-center gap-4 flex-wrap">
                <div className="flex items-center gap-1">
                  <IconButton icon={ChevronLeft} label="Previous page" size="sm" disabled={safePage <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} />
                  {pageNumbers.map((n, i) =>
                    n === 'dots' ? (
                      <span key={`d${i}`} className="px-1 text-xs text-faint">…</span>
                    ) : (
                      <button
                        key={n}
                        onClick={() => setPage(n)}
                        aria-current={safePage === n ? 'page' : undefined}
                        className={cn(
                          'min-w-7 h-7 px-1.5 rounded-lg text-xs font-semibold tabular-nums active:scale-90',
                          safePage === n ? 'bg-primary text-white shadow-sm' : 'text-muted hover:bg-subtle hover:text-ink',
                        )}
                      >
                        {n}
                      </button>
                    ),
                  )}
                  <IconButton icon={ChevronRight} label="Next page" size="sm" disabled={safePage >= totalPages} onClick={() => setPage(p => Math.min(totalPages, p + 1))} />
                </div>
                <div className="flex items-center gap-2 text-[13px] text-muted">
                  <span className="whitespace-nowrap">Rows per page</span>
                  <div className="w-20">
                    <Select
                      compact
                      value={String(pageSize)}
                      onChange={v => setPageSize(Number(v))}
                      options={[10, 25, 50, 100].map(n => ({ value: String(n), label: String(n) }))}
                      searchable={false}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </Card>
      </PageBody>

      {/* Settle modal */}
      <Modal
        open={!!settling}
        onClose={closeSettle}
        title="Record payment"
        description={settleShown ? `${settleShown.customer.customer_name || 'Walk-in'} · ${settleShown.bill.invoice_no}` : undefined}
        icon={IndianRupee}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={closeSettle} disabled={saving}>Cancel</Button>
            <Button onClick={handleSettle} loading={saving}>{saving ? 'Saving…' : 'Confirm payment'}</Button>
          </>
        }
      >
        {settleShown && (() => {
          const { bill, customer } = settleShown;
          return (
            <div className="space-y-5">
              <dl className="rounded-xl border border-line divide-y divide-line-soft text-sm overflow-hidden">
                <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">Customer</dt><dd className="font-medium text-ink truncate">{customer.customer_name}</dd></div>
                <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">Invoice</dt><dd className="font-mono font-medium text-ink">{bill.invoice_no}</dd></div>
                <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">Bill total</dt><dd className="font-semibold text-ink tabular-nums">{money(bill.bill_total)}</dd></div>
                <div className="flex justify-between gap-3 px-4 py-2.5"><dt className="text-muted">Already paid</dt><dd className="font-semibold text-success tabular-nums">{money(bill.amount_paid)}</dd></div>
                <div className="flex justify-between gap-3 px-4 py-3 bg-danger-soft"><dt className="font-medium text-danger">Amount due</dt><dd className="font-bold text-danger tabular-nums">{money(bill.amount_due)}</dd></div>
              </dl>

              <Field label="Amount received" hint={`Maximum ${money(bill.amount_due)}. Overpayment is not allowed.`}>
                <Input
                  type="number"
                  min="0.01"
                  max={bill.amount_due}
                  step="0.01"
                  inputMode="decimal"
                  prefix="₹"
                  value={settleAmount}
                  onChange={e => {
                    const v = e.target.value;
                    const n = Number(v);
                    if (n > bill.amount_due) { setSettleAmount(String(bill.amount_due.toFixed(2))); return; }
                    setSettleAmount(v);
                  }}
                  className="font-semibold tabular-nums"
                />
              </Field>

              <FormGrid cols={2}>
                <Field label="Payment method">
                  <Select value={settleMethod} onChange={setSettleMethod} options={PAYMENT_METHODS.map(m => ({ value: m, label: m }))} />
                </Field>
                <Field label="Date">
                  <DatePicker value={settleDate} onChange={v => setSettleDate(v)} placeholder="Select date" clearable={false} />
                </Field>
              </FormGrid>

              <Field label="Notes" hint="Optional">
                <Input value={settleNotes} onChange={e => setSettleNotes(e.target.value)} placeholder="e.g. received at counter" />
              </Field>

              <div
                className={cn(
                  'flex items-center justify-between px-4 py-3 rounded-xl border transition-colors duration-200',
                  settleRemainingPreview > 0 ? 'bg-warning-soft border-warning-line' : 'bg-success-soft border-success-line',
                )}
              >
                <span className={cn('text-[13px] font-medium', settleRemainingPreview > 0 ? 'text-warning' : 'text-success')}>
                  Remaining after payment
                </span>
                <span className={cn('text-base font-bold tabular-nums', settleRemainingPreview > 0 ? 'text-warning' : 'text-success')}>
                  {money(settleRemainingPreview)}
                </span>
              </div>
            </div>
          );
        })()}
      </Modal>
    </div>
  );
}

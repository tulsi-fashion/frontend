'use client';
import { useEffect, useMemo, useRef, useState, useCallback, ReactNode } from 'react';
import Link from 'next/link';
import { RefreshCw, Users, X, ShoppingCart, Pencil, FileText, Wallet, Phone, Building2, SlidersHorizontal, ChevronRight } from 'lucide-react';
import { api } from '../../../lib/api';
import { useBillScan, ScannedBill } from '../../../lib/billScan';
import { money, formatDate, cn } from '../../../lib/utils';
import { Customer, Sale, Credit } from '../../../types';
import {
  PageHeader, PageBody, Card, Button, ButtonLink, IconButton, Input, SearchInput, Textarea,
  Field, FormGrid, Badge, StatusBadge, EmptyState, SkeletonRows, Skeleton, Tabs, Select, DatePicker,
  RefreshBar, TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';
import { useLoadPhase } from '../../../lib/hooks';

interface CustomerStats {
  customer: Customer;
  total_purchases: number;
  invoice_count: number;
  balance_due: number;
  last_bill_date?: string | null;
}

type StatusFilter = 'all' | 'due' | 'paid' | 'no_bills';
type SortKey = 'name' | 'purchases' | 'due' | 'bills' | 'recent' | 'newest';

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'due', label: 'Highest due' },
  { value: 'purchases', label: 'Top buyers' },
  { value: 'bills', label: 'Most bills' },
  { value: 'recent', label: 'Recently billed' },
  { value: 'newest', label: 'Newest customers' },
];

/** Advanced filters, sent to /api/customers as-is (empty = not applied). */
const EMPTY_ADV = { min_purchases: '', max_purchases: '', min_due: '', max_due: '', min_bills: '', from: '', to: '' };
type AdvFilters = typeof EMPTY_ADV;

const rangeError = (min: string, max: string) =>
  min !== '' && max !== '' && Number(min) > Number(max) ? 'Min is more than max' : undefined;

interface CustomerProfile {
  stats: CustomerStats;
  invoices: Sale[];
  credits: Credit[];
}

const CREDIT_LABEL: Record<string, string> = {
  credit: 'Credit',
  payment: 'Payment',
  partial_settlement: 'Partial settlement',
  adjustment: 'Adjustment (bill edited)',
};

const EMPTY_EDIT = { name: '', phone: '', email: '', company: '', address: '', notes: '' };

function initials(name: string) {
  const parts = (name || '?').trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

/** Compact KPI tile sized for the narrow profile panel. */
function MiniStat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'danger' | 'success' }) {
  return (
    <div
      className={cn(
        'rounded-xl border px-3 py-2.5 min-w-0',
        tone === 'danger' ? 'bg-danger-soft border-danger-line' : tone === 'success' ? 'bg-success-soft border-success-line' : 'bg-soft border-line-soft',
      )}
    >
      <p className={cn('text-xs font-medium', tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : 'text-muted')}>{label}</p>
      <p className={cn('text-[15px] font-bold tabular-nums mt-0.5 truncate', tone === 'danger' ? 'text-danger' : tone === 'success' ? 'text-success' : 'text-ink')}>
        {value}
      </p>
    </div>
  );
}

/** Small heading for a section inside the profile panel. */
function SectionTitle({ icon: Icon, title, count }: { icon: React.ComponentType<{ className?: string }>; title: string; count: number }) {
  return (
    <div className="flex items-center gap-2 px-5 pt-4 pb-2">
      <Icon className="w-4 h-4 text-faint" />
      <h3 className="text-sm font-semibold text-ink flex-1">{title}</h3>
      <Badge>{count}</Badge>
    </div>
  );
}

export default function CustomersPage() {
  const [customers, setCustomers] = useState<CustomerStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [sort, setSort] = useState<SortKey>('name');
  const [adv, setAdv] = useState<AdvFilters>(EMPTY_ADV);
  const [showAdv, setShowAdv] = useState(false);
  const [counts, setCounts] = useState({ all: 0, due: 0, paid: 0, no_bills: 0 });
  const [total, setTotal] = useState(0);
  const reqId = useRef(0);
  const [selected, setSelected] = useState<CustomerProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState(EMPTY_EDIT);
  const [editSaving, setEditSaving] = useState(false);
  // invoice highlighted in the profile after a POS receipt is scanned
  const [scannedInvoiceId, setScannedInvoiceId] = useState<string | null>(null);

  // an invalid range (min > max) is shown as an error and left out of the request
  const advErrors = {
    purchases: rangeError(adv.min_purchases, adv.max_purchases),
    due: rangeError(adv.min_due, adv.max_due),
    dates: adv.from && adv.to && adv.from > adv.to ? 'From is after To' : undefined,
  };
  const query = useMemo(() => {
    const p = new URLSearchParams({ search, status, sort, limit: '500' });
    const put = (k: keyof AdvFilters, skip?: string) => { if (adv[k] !== '' && !skip) p.set(k, adv[k]); };
    put('min_purchases', advErrors.purchases); put('max_purchases', advErrors.purchases);
    put('min_due', advErrors.due); put('max_due', advErrors.due);
    put('min_bills');
    put('from', advErrors.dates); put('to', advErrors.dates);
    return p.toString();
  }, [search, status, sort, adv, advErrors.purchases, advErrors.due, advErrors.dates]);

  const loadCustomers = useCallback(async () => {
    const id = ++reqId.current; // ignore responses that arrive after a newer request
    setLoading(true);
    try {
      const res = await api.get(`/api/customers?${query}`);
      if (id !== reqId.current) return;
      const data = res?.success?.data;
      const list: (Customer & { total_purchases?: number; invoice_count?: number; balance_due?: number; last_bill_date?: string | null })[] =
        Array.isArray(data?.customers) ? data.customers : [];
      setCustomers(list.map(({ total_purchases, invoice_count, balance_due, last_bill_date, ...customer }) => ({
        customer,
        total_purchases: Number(total_purchases || 0),
        invoice_count: Number(invoice_count || 0),
        balance_due: Number(balance_due || 0),
        last_bill_date: last_bill_date ?? null,
      })));
      if (data?.counts) setCounts(data.counts);
      setTotal(Number(data?.total) || list.length);
    } catch {
      if (id === reqId.current) showToast('Failed to load customers', 'error');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [query]);

  // One fetch per change: immediate on open / tab revisit / tab or sort change,
  // debounced while typing in the search box or an amount field.
  const typedKey = [search, adv.min_purchases, adv.max_purchases, adv.min_due, adv.max_due, adv.min_bills].join('|');
  const lastTyped = useRef(typedKey);
  useEffect(() => {
    const typing = lastTyped.current !== typedKey;
    lastTyped.current = typedKey;
    const t = setTimeout(() => loadCustomers(), typing ? 350 : 0);
    return () => clearTimeout(t);
  }, [loadCustomers, typedKey]);

  const setAdvField = (k: keyof AdvFilters) => (v: string) => setAdv(a => ({ ...a, [k]: v }));
  const amountInput = (k: keyof AdvFilters) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setAdvField(k)(e.target.value.replace(/[^\d.]/g, ''));
  const advCount = [
    adv.min_purchases || adv.max_purchases, adv.min_due || adv.max_due, adv.min_bills, adv.from || adv.to,
  ].filter(Boolean).length;
  const anyFilter = advCount > 0 || status !== 'all' || search.trim() !== '';
  function clearAll() { setAdv(EMPTY_ADV); setStatus('all'); setSearch(''); }
  const { initialLoading, refreshing } = useLoadPhase(loading);

  function viewCustomer(c: CustomerStats) {
    setScannedInvoiceId(null);
    return openProfile(c.customer.id, c);
  }

  /** Load a customer's profile by id. `stats` comes from the list row when we have it, else from the API. */
  async function openProfile(customerId: string, stats?: CustomerStats, scanned?: ScannedBill) {
    setSelected(null);
    setEditMode(false);
    setProfileLoading(true);
    try {
      const res = await api.get(`/api/customers/${customerId}`);
      const d = res?.success?.data;
      if (!d?.customer) throw new Error('not found');
      const c: CustomerStats = stats ?? {
        customer: d.customer,
        total_purchases: Number(d.stats?.total_purchases || 0),
        invoice_count: Number(d.stats?.invoice_count || 0),
        balance_due: Number(d.stats?.total_due || 0),
      };
      let invoices: Sale[] = Array.isArray(d.sales) ? d.sales : [];
      // profile lists the latest 20 bills — make sure an older scanned bill still shows (on top)
      if (scanned && !invoices.some(i => i.id === scanned.id)) invoices = [scanned as unknown as Sale, ...invoices];
      setSelected({ stats: c, invoices, credits: Array.isArray(d.credits) ? d.credits : [] });
      setEditForm({
        name: c.customer.name || '',
        phone: c.customer.phone || '',
        email: c.customer.email || '',
        company: c.customer.company || '',
        address: c.customer.address || '',
        notes: c.customer.notes || '',
      });
    } catch {
      showToast('Failed to load customer details', 'error');
    } finally {
      setProfileLoading(false);
    }
  }

  // Scanned a POS receipt → open that bill's customer and highlight the bill
  useBillScan(bill => {
    if (!bill.customer_id) {
      showToast(`${bill.invoice_no} is a walk-in bill — opening the bill`);
      return false; // no customer → default: open the bill page
    }
    setScannedInvoiceId(bill.id);
    openProfile(bill.customer_id, customers.find(c => c.customer.id === bill.customer_id), bill);
    showToast(`Bill ${bill.invoice_no} · ${bill.customer_name || 'customer'}`);
  });

  async function saveEdit() {
    if (!selected) return;
    setEditSaving(true);
    try {
      await api.put(`/api/customers/${selected.stats.customer.id}`, editForm);
      showToast('Customer updated');
      setEditMode(false);
      loadCustomers();
    } catch {
      showToast('Failed to update customer', 'error');
    } finally {
      setEditSaving(false);
    }
  }

  const setField = (field: keyof typeof EMPTY_EDIT) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setEditForm(f => ({ ...f, [field]: e.target.value }));

  return (
    <div>
      <PageHeader
        title="Customers"
        subtitle="Purchase history, dues and contact details"
        meta={!initialLoading && <Badge className="tabular-nums">{counts.all}</Badge>}
      />

      <PageBody>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_420px] gap-5 items-start">
          {/* Customer list */}
          <Card padding="none" className="min-w-0 relative">
            <RefreshBar active={refreshing} />
            {/* Payment status */}
            <div className="px-4 sm:px-5 pt-3">
              <Tabs<StatusFilter>
                value={status}
                onChange={setStatus}
                options={[
                  { value: 'all', label: 'All', count: counts.all },
                  { value: 'due', label: 'Due', count: counts.due },
                  { value: 'paid', label: 'Paid', count: counts.paid },
                  { value: 'no_bills', label: 'No bills', count: counts.no_bills },
                ]}
              />
            </div>

            {/* Toolbar */}
            <div className="flex items-center gap-2 flex-wrap px-4 sm:px-5 py-3 border-b border-line-soft">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search by name, phone or company…"
                wrapperClassName="flex-1 min-w-[180px]"
              />
              <Select
                compact
                searchable={false}
                value={sort}
                onChange={v => setSort(v as SortKey)}
                options={SORT_OPTIONS}
                className="w-[170px]"
              />
              <Button
                variant={showAdv || advCount > 0 ? 'soft' : 'secondary'}
                icon={SlidersHorizontal}
                onClick={() => setShowAdv(s => !s)}
                aria-expanded={showAdv}
              >
                Filters
                {advCount > 0 && (
                  <span className="ml-0.5 min-w-5 h-5 px-1.5 rounded-full bg-primary text-white text-[11px] font-semibold inline-flex items-center justify-center tabular-nums tf-pop-in">
                    {advCount}
                  </span>
                )}
              </Button>
              <IconButton icon={RefreshCw} label="Refresh" variant="secondary" onClick={() => loadCustomers()} />
            </div>

            {/* Advanced filters (animated open/close) */}
            <div
              className={cn(
                'grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(.2,.8,.2,1)]',
                showAdv ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
              )}
            >
              <div className="overflow-hidden" inert={!showAdv}>
                <div className={cn('px-4 sm:px-5 py-4 bg-soft border-b border-line-soft transition-opacity duration-300', showAdv ? 'opacity-100' : 'opacity-0')}>
                  <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Field label="Total purchases" error={advErrors.purchases}>
                      <div className="flex items-center gap-1.5">
                        <Input inputSize="sm" prefix="₹" inputMode="decimal" placeholder="Min" value={adv.min_purchases} onChange={amountInput('min_purchases')} invalid={!!advErrors.purchases} />
                        <span className="text-faint">–</span>
                        <Input inputSize="sm" prefix="₹" inputMode="decimal" placeholder="Max" value={adv.max_purchases} onChange={amountInput('max_purchases')} invalid={!!advErrors.purchases} />
                      </div>
                    </Field>
                    <Field label="Balance due" error={advErrors.due}>
                      <div className="flex items-center gap-1.5">
                        <Input inputSize="sm" prefix="₹" inputMode="decimal" placeholder="Min" value={adv.min_due} onChange={amountInput('min_due')} invalid={!!advErrors.due} />
                        <span className="text-faint">–</span>
                        <Input inputSize="sm" prefix="₹" inputMode="decimal" placeholder="Max" value={adv.max_due} onChange={amountInput('max_due')} invalid={!!advErrors.due} />
                      </div>
                    </Field>
                    <Field label="Billed between" error={advErrors.dates}>
                      <div className="flex items-center gap-1.5">
                        <DatePicker compact value={adv.from} onChange={setAdvField('from')} placeholder="From" className="flex-1 min-w-0" />
                        <span className="text-faint">–</span>
                        <DatePicker compact value={adv.to} onChange={setAdvField('to')} placeholder="To" className="flex-1 min-w-0" />
                      </div>
                    </Field>
                    <Field label="Minimum bills">
                      <Input inputSize="sm" inputMode="numeric" placeholder="Any" value={adv.min_bills} onChange={e => setAdvField('min_bills')(e.target.value.replace(/\D/g, ''))} />
                    </Field>
                  </div>
                  <div className="flex items-center justify-between gap-3 mt-3 flex-wrap">
                    <p className="text-xs text-muted">
                      {advCount > 0 ? `${advCount} filter${advCount > 1 ? 's' : ''} applied · ` : ''}
                      <span className="tabular-nums">{total}</span> customer{total === 1 ? '' : 's'} match
                    </p>
                    <Button size="xs" variant="ghost" icon={X} onClick={clearAll} disabled={!anyFilter}>Clear all filters</Button>
                  </div>
                </div>
              </div>
            </div>

            <div className={cn('transition-opacity duration-200', refreshing && 'opacity-60')}>
            {initialLoading ? (
              <SkeletonRows rows={6} className="p-4 sm:p-5" />
            ) : customers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No customers found"
                description={anyFilter ? 'No customer matches these filters.' : 'Customers appear here after their first bill.'}
                action={anyFilter ? <Button variant="secondary" size="sm" icon={X} onClick={clearAll}>Clear filters</Button> : undefined}
              />
            ) : (
              <TableWrap flush>
                <THead>
                  <Th>Name</Th>
                  <Th>Phone</Th>
                  <Th align="right">Total purchases</Th>
                  <Th align="right">Balance due</Th>
                  <Th align="right"><span className="sr-only">Actions</span></Th>
                </THead>
                <TBody>
                  {customers.map(c => {
                    const isSel = selected?.stats.customer.id === c.customer.id;
                    return (
                      <Tr key={c.customer.id} selected={isSel} onClick={() => viewCustomer(c)} className="tf-list-in">
                        <Td>
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={cn(
                                'w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 transition-colors',
                                isSel ? 'bg-primary text-white' : 'bg-primary-soft text-primary',
                              )}
                            >
                              {initials(c.customer.name)}
                            </span>
                            <div className="min-w-0">
                              <p className="font-medium text-ink whitespace-nowrap">{c.customer.name}</p>
                              <p className="text-xs text-muted whitespace-nowrap tabular-nums">
                                {c.invoice_count > 0
                                  ? <>{c.invoice_count} bill{c.invoice_count === 1 ? '' : 's'}{c.last_bill_date && <> · last {formatDate(c.last_bill_date)}</>}</>
                                  : 'No bills yet'}
                              </p>
                            </div>
                          </div>
                        </Td>
                        <Td className="text-muted whitespace-nowrap tabular-nums">{c.customer.phone || '—'}</Td>
                        <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(c.total_purchases)}</Td>
                        <Td align="right" className="whitespace-nowrap">
                          {c.balance_due > 0
                            ? <span className="font-semibold text-danger tabular-nums">{money(c.balance_due)}</span>
                            : c.invoice_count > 0
                              ? <Badge tone="success" dot>Paid</Badge>
                              : <span className="text-faint">—</span>}
                        </Td>
                        <Td align="right">
                          <Button
                            size="xs"
                            variant={isSel ? 'soft' : 'secondary'}
                            onClick={e => { e.stopPropagation(); viewCustomer(c); }}
                          >
                            View
                          </Button>
                        </Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </TableWrap>
            )}
            </div>
          </Card>

          {/* Customer profile */}
          <Card padding="none" className="lg:sticky lg:top-4 min-w-0">
            {profileLoading ? (
              <div className="p-5 space-y-4 tf-fade-in">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-12 h-12 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[0, 1, 2].map(i => <Skeleton key={i} className="h-16 rounded-xl" />)}
                </div>
                <SkeletonRows rows={3} rowClassName="h-10" />
              </div>
            ) : !selected ? (
              <EmptyState icon={Users} title="No customer selected" description="Pick a customer from the list to see their profile, bills and payments." />
            ) : (
              <div key={selected.stats.customer.id} className="tf-pop-in">
                {/* Identity */}
                <div className="flex items-start gap-3 px-5 pt-5">
                  <span className="w-12 h-12 rounded-full bg-primary-soft text-primary flex items-center justify-center text-base font-semibold shrink-0">
                    {initials(selected.stats.customer.name)}
                  </span>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <h2 className="text-base font-semibold text-ink leading-snug truncate">{selected.stats.customer.name}</h2>
                    <div className="mt-1 space-y-0.5">
                      {selected.stats.customer.company && (
                        <p className="flex items-center gap-1.5 text-[13px] text-muted min-w-0">
                          <Building2 className="w-3.5 h-3.5 text-faint shrink-0" />
                          <span className="truncate">{selected.stats.customer.company}</span>
                        </p>
                      )}
                      {selected.stats.customer.phone && (
                        <p className="flex items-center gap-1.5 text-[13px] text-muted tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-faint shrink-0" />
                          {selected.stats.customer.phone}
                        </p>
                      )}
                    </div>
                  </div>
                  <IconButton icon={X} label="Close profile" size="sm" onClick={() => setSelected(null)} />
                </div>

                {/* Stats */}
                <div className="grid grid-cols-3 gap-2 px-5 mt-4">
                  <MiniStat label="Purchases" value={money(selected.stats.total_purchases)} />
                  <MiniStat label="Invoices" value={selected.stats.invoice_count} />
                  <MiniStat
                    label="Balance due"
                    value={selected.stats.balance_due > 0 ? money(selected.stats.balance_due) : 'Clear'}
                    tone={selected.stats.balance_due > 0 ? 'danger' : 'success'}
                  />
                </div>

                {/* Actions */}
                <div className="flex gap-2 px-5 mt-4">
                  <ButtonLink
                    href={`/billing?customer=${encodeURIComponent(selected.stats.customer.name)}&phone=${encodeURIComponent(selected.stats.customer.phone || '')}`}
                    icon={ShoppingCart}
                    className="flex-1 min-w-0"
                  >
                    <span className="truncate">New bill for {selected.stats.customer.name}</span>
                  </ButtonLink>
                  <Button
                    variant={editMode ? 'soft' : 'secondary'}
                    icon={editMode ? X : Pencil}
                    onClick={() => setEditMode(!editMode)}
                  >
                    {editMode ? 'Cancel' : 'Edit'}
                  </Button>
                </div>

                {/* Edit form */}
                {editMode && (
                  <div className="mx-5 mt-4 p-4 rounded-xl border border-line bg-soft space-y-4 tf-drop-in">
                    <FormGrid cols={2}>
                      <Field label="Name"><Input value={editForm.name} onChange={setField('name')} /></Field>
                      <Field label="Phone"><Input value={editForm.phone} onChange={setField('phone')} inputMode="tel" /></Field>
                      <Field label="Email"><Input value={editForm.email} onChange={setField('email')} type="email" /></Field>
                      <Field label="Company"><Input value={editForm.company} onChange={setField('company')} /></Field>
                    </FormGrid>
                    <Field label="Address"><Input value={editForm.address} onChange={setField('address')} /></Field>
                    <Field label="Notes"><Textarea value={editForm.notes} onChange={setField('notes')} rows={2} /></Field>
                    <div className="flex justify-end gap-2">
                      <Button variant="ghost" onClick={() => setEditMode(false)}>Cancel</Button>
                      <Button onClick={saveEdit} loading={editSaving}>{editSaving ? 'Saving…' : 'Save changes'}</Button>
                    </div>
                  </div>
                )}

                {/* Invoice history */}
                <div className="mt-5 border-t border-line-soft">
                  <SectionTitle icon={FileText} title="Invoice history" count={selected.invoices.length} />
                  {selected.invoices.length === 0 ? (
                    <p className="px-5 pb-4 text-[13px] text-muted">No invoices yet.</p>
                  ) : (
                    <ul className="px-3 pb-3 max-h-56 overflow-y-auto">
                      {selected.invoices.map(inv => (
                        <li key={inv.id} className="tf-list-in">
                          <Link
                            href={`/bills/${inv.id}`}
                            title={`Open bill ${inv.invoice_no}`}
                            className={cn(
                              'group flex items-center gap-3 px-2 py-2 rounded-lg transition-colors',
                              inv.id === scannedInvoiceId ? 'bg-primary-soft ring-1 ring-primary/30' : 'hover:bg-soft',
                            )}
                          >
                            <div className="flex-1 min-w-0">
                              <p className="font-mono text-[13px] font-medium text-primary truncate group-hover:underline underline-offset-2">{inv.invoice_no}</p>
                              <p className="text-xs text-muted">{formatDate(inv.date)}</p>
                            </div>
                            <span className="text-sm font-semibold text-ink tabular-nums">{money(inv.total)}</span>
                            <StatusBadge status={inv.payment_status} className="w-[76px] justify-center" />
                            <ChevronRight className="w-4 h-4 -ml-1 text-faint shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Credit history */}
                <div className="border-t border-line-soft">
                  <SectionTitle icon={Wallet} title="Credit / payment history" count={selected.credits.length} />
                  {selected.credits.length === 0 ? (
                    <p className="px-5 pb-5 text-[13px] text-muted">No credit records.</p>
                  ) : (
                    <ul className="px-3 pb-3 max-h-48 overflow-y-auto">
                      {selected.credits.map(cr => {
                        const body = (
                          <>
                            <div className="flex-1 min-w-0">
                              <p className="text-[13px] font-medium text-ink-2 truncate">{CREDIT_LABEL[cr.type] ?? cr.type}</p>
                              <p className="text-xs text-muted truncate">
                                {formatDate(cr.date)}
                                {cr.reference && <> · <span className={cn('font-mono', cr.sale_id && 'text-primary group-hover:underline underline-offset-2')}>{cr.reference}</span></>}
                              </p>
                            </div>
                            <span className="text-sm font-semibold text-ink tabular-nums">{money(cr.amount)}</span>
                          </>
                        );
                        return (
                          <li key={cr.id} className="tf-list-in">
                            {cr.sale_id ? (
                              <Link
                                href={`/bills/${cr.sale_id}`}
                                title={`Open bill ${cr.reference}`}
                                className="group flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-soft transition-colors"
                              >
                                {body}
                                <ChevronRight className="w-4 h-4 -ml-1 text-faint shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                              </Link>
                            ) : (
                              <div className="flex items-center gap-3 px-2 py-2 rounded-lg">{body}</div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </Card>
        </div>
      </PageBody>
    </div>
  );
}

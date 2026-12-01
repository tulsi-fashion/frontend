'use client';
import { useEffect, useState, useCallback, ReactNode } from 'react';
import { RefreshCw, Users, X, ShoppingCart, Pencil, FileText, Wallet, Phone, Building2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { money, formatDate, cn } from '../../../lib/utils';
import { Customer, Sale, Credit } from '../../../types';
import {
  PageHeader, PageBody, Card, Button, ButtonLink, IconButton, Input, SearchInput, Textarea,
  Field, FormGrid, Badge, StatusBadge, EmptyState, SkeletonRows, Skeleton,
  TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';

interface CustomerStats {
  customer: Customer;
  total_purchases: number;
  invoice_count: number;
  balance_due: number;
}

interface CustomerProfile {
  stats: CustomerStats;
  invoices: Sale[];
  credits: Credit[];
}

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
  const [selected, setSelected] = useState<CustomerProfile | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editForm, setEditForm] = useState(EMPTY_EDIT);
  const [editSaving, setEditSaving] = useState(false);

  const loadCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/customers?search=${encodeURIComponent(search)}&limit=500`);
      const list: (Customer & { total_purchases?: number; invoice_count?: number; balance_due?: number })[] =
        Array.isArray(res?.success?.data?.customers) ? res.success.data.customers : [];
      setCustomers(list.map(({ total_purchases, invoice_count, balance_due, ...customer }) => ({
        customer,
        total_purchases: Number(total_purchases || 0),
        invoice_count: Number(invoice_count || 0),
        balance_due: Number(balance_due || 0),
      })));
    } catch {
      showToast('Failed to load customers', 'error');
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => { loadCustomers(); }, [loadCustomers]);

  useEffect(() => {
    const t = setTimeout(() => loadCustomers(), 300);
    return () => clearTimeout(t);
  }, [search, loadCustomers]);

  async function viewCustomer(c: CustomerStats) {
    setSelected(null);
    setEditMode(false);
    setProfileLoading(true);
    try {
      const res = await api.get(`/api/customers/${c.customer.id}`);
      const d = res?.success?.data;
      if (!d) throw new Error('not found');
      setSelected({
        stats: c,
        invoices: Array.isArray(d.sales) ? d.sales : [],
        credits: Array.isArray(d.credits) ? d.credits : [],
      });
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
        meta={!loading && <Badge>{customers.length}</Badge>}
      />

      <PageBody>
        <div className="grid lg:grid-cols-[minmax(0,1fr)_420px] gap-5 items-start">
          {/* Customer list */}
          <Card padding="none" className="min-w-0">
            <div className="flex items-center gap-2 px-4 sm:px-5 py-4 border-b border-line-soft">
              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Search by name or phone…"
                wrapperClassName="flex-1 min-w-0"
              />
              <IconButton icon={RefreshCw} label="Refresh" variant="secondary" onClick={() => loadCustomers()} />
            </div>

            {loading ? (
              <SkeletonRows rows={6} className="p-4 sm:p-5" />
            ) : customers.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No customers found"
                description={search ? 'Try a different name or phone number.' : 'Customers appear here after their first bill.'}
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
                            <span className="font-medium text-ink whitespace-nowrap">{c.customer.name}</span>
                          </div>
                        </Td>
                        <Td className="text-muted whitespace-nowrap tabular-nums">{c.customer.phone || '—'}</Td>
                        <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(c.total_purchases)}</Td>
                        <Td align="right" className="whitespace-nowrap">
                          {c.balance_due > 0
                            ? <span className="font-semibold text-danger tabular-nums">{money(c.balance_due)}</span>
                            : <Badge tone="success" dot>Clear</Badge>}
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
                        <li key={inv.id} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-soft tf-list-in">
                          <div className="flex-1 min-w-0">
                            <p className="font-mono text-[13px] font-medium text-primary truncate">{inv.invoice_no}</p>
                            <p className="text-xs text-muted">{formatDate(inv.date)}</p>
                          </div>
                          <span className="text-sm font-semibold text-ink tabular-nums">{money(inv.total)}</span>
                          <StatusBadge status={inv.payment_status} className="w-[76px] justify-center" />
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
                      {selected.credits.map(cr => (
                        <li key={cr.id} className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-soft tf-list-in">
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-medium text-ink-2 capitalize truncate">{cr.type}</p>
                            <p className="text-xs text-muted">{formatDate(cr.date)}</p>
                          </div>
                          <span className="text-sm font-semibold text-ink tabular-nums">{money(cr.amount)}</span>
                        </li>
                      ))}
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

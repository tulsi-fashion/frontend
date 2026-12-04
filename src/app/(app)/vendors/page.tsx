'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, UserPlus, Truck, RefreshCw, Package, Wallet, AlertCircle, CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { money, formatDate, cn } from '../../../lib/utils';
import { VendorRow } from '../../../types';
import {
  PageHeader, PageBody, Card, Button, ButtonLink, IconButton, SearchInput, StatCard, Badge, Switch, Tabs, ConfirmDialog,
  EmptyState, SkeletonRows, RefreshBar, TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';
import PurchaseFormModal from '../../../components/vendors/PurchaseFormModal';
import VendorFormModal from '../../../components/vendors/VendorFormModal';
import { useLoadPhase } from '../../../lib/hooks';

type StatusFilter = 'all' | 'active' | 'inactive' | 'deleted';
const EMPTY_COUNTS = { all: 0, active: 0, inactive: 0, deleted: 0 };

export default function VendorsPage() {
  const router = useRouter();
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [counts, setCounts] = useState(EMPTY_COUNTS);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [vendorOpen, setVendorOpen] = useState(false);
  const [editing, setEditing] = useState<VendorRow | null>(null);
  const [toDelete, setToDelete] = useState<VendorRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState<string | null>(null);

  const load = useCallback(async (q: string, st: StatusFilter) => {
    setLoading(true);
    try {
      const res = await api.get(`/api/vendors?search=${encodeURIComponent(q)}&status=${st}`);
      setVendors(res?.success?.data?.vendors || []);
      setCounts(res?.success?.data?.counts || EMPTY_COUNTS);
    } catch {
      showToast('Failed to load vendors', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search, status), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search, status, load]);

  const reload = () => load(search, status);
  const { initialLoading, refreshing } = useLoadPhase(loading);

  async function toggleActive(v: VendorRow, next: boolean) {
    setToggling(v.id);
    // optimistic — flip right away, roll back on failure
    setVendors(list => list.map(x => (x.id === v.id ? { ...x, is_active: next } : x)));
    try {
      const res = await api.patch(`/api/vendors/${v.id}/status`, { is_active: next });
      if (!res?.success) throw new Error(res?.error?.message);
      showToast(`${v.name} ${next ? 'activated' : 'deactivated'}`);
      reload();
    } catch (e) {
      setVendors(list => list.map(x => (x.id === v.id ? { ...x, is_active: !next } : x)));
      showToast((e as Error)?.message || 'Failed to update status', 'error');
    } finally {
      setToggling(null);
    }
  }

  async function confirmDelete() {
    if (!toDelete) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/api/vendors/${toDelete.id}`);
      if (!res?.success) { showToast(res?.error?.message || 'Failed to delete vendor', 'error'); return; }
      showToast(`${toDelete.name} deleted`);
      setToDelete(null);
      reload();
    } catch {
      showToast('Failed to delete vendor', 'error');
    } finally {
      setDeleting(false);
    }
  }

  // Summary cards cover vendors still in use — deleted ones are history only
  const liveVendors = vendors.filter(v => !v.is_deleted);
  const totals = liveVendors.reduce(
    (a, v) => ({ purchase: a.purchase + v.total_purchase, paid: a.paid + v.total_paid, due: a.due + v.due }),
    { purchase: 0, paid: 0, due: 0 }
  );

  const emptyText = search
    ? { title: 'No vendors match your search', description: 'Try a different name, code or mobile number.' }
    : status === 'deleted'
      ? { title: 'No deleted vendors', description: 'Vendors you delete stay listed here, marked as deleted.' }
    : status === 'inactive'
      ? { title: 'No inactive vendors', description: 'Vendors you deactivate show up here.' }
      : status === 'active'
        ? { title: 'No active vendors', description: 'Add a vendor or activate an inactive one.' }
        : { title: 'No vendors yet', description: 'Add your first vendor, then record purchases from them.' };

  return (
    <div>
      <PageHeader
        title="Vendors"
        subtitle="Suppliers, purchases and outstanding dues"
        actions={
          <>
            <Button variant="secondary" icon={UserPlus} onClick={() => setVendorOpen(true)}>Add vendor</Button>
            <Button icon={Plus} onClick={() => setPurchaseOpen(true)}>New purchase</Button>
          </>
        }
      />
      <PageBody>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Vendors" value={liveVendors.length} icon={Truck} tone="primary" loading={initialLoading} />
          <StatCard label="Total purchased" value={money(totals.purchase)} icon={Package} tone="neutral" loading={initialLoading} />
          <StatCard label="Total paid" value={money(totals.paid)} icon={Wallet} tone="success" loading={initialLoading} />
          <StatCard
            label="Total due"
            value={totals.due > 0 ? money(totals.due) : 'Clear'}
            icon={totals.due > 0 ? AlertCircle : CheckCircle2}
            tone={totals.due > 0 ? 'danger' : 'success'}
            loading={initialLoading}
          />
        </div>

        <Card padding="none" className="relative">
          <RefreshBar active={refreshing} />
          <div className="px-4 sm:px-5 pt-3 border-b border-line-soft">
            <Tabs
              value={status}
              onChange={setStatus}
              options={[
                { value: 'all', label: 'All', count: counts.all },
                { value: 'active', label: 'Active', count: counts.active },
                { value: 'inactive', label: 'Inactive', count: counts.inactive },
                { value: 'deleted', label: 'Deleted', count: counts.deleted },
              ]}
            />
          </div>
          <div className="flex items-center gap-2 px-4 sm:px-5 py-4 border-b border-line-soft">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search by name, code or mobile…"
              wrapperClassName="flex-1 min-w-0 sm:max-w-md"
            />
            <IconButton icon={RefreshCw} label="Refresh" variant="secondary" onClick={reload} />
          </div>

          <div className={cn('transition-opacity duration-200', refreshing && 'opacity-60')}>
          {initialLoading ? (
            <SkeletonRows rows={5} className="p-4 sm:p-5" />
          ) : vendors.length === 0 ? (
            <EmptyState
              icon={Truck}
              title={emptyText.title}
              description={emptyText.description}
              action={!search && status === 'all' && <Button icon={UserPlus} onClick={() => setVendorOpen(true)}>Add vendor</Button>}
            />
          ) : (
            <div key={status} className="tf-fade-in">
              <TableWrap flush>
                <THead>
                  <Th>Code</Th>
                  <Th>Vendor</Th>
                  <Th>Status</Th>
                  <Th align="right">Purchases</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Paid</Th>
                  <Th align="right">Due</Th>
                  <Th>Last purchase</Th>
                  <Th align="right"><span className="sr-only">Actions</span></Th>
                </THead>
                <TBody>
                  {vendors.map(v => {
                    const deleted = !!v.is_deleted;
                    const active = !deleted && v.is_active !== false;
                    return (
                      <Tr key={v.id} onClick={() => router.push(`/vendors/${v.id}`)} className={cn('tf-list-in', deleted && 'bg-soft/60')}>
                        <Td className={cn('font-mono text-[13px] font-semibold whitespace-nowrap transition-colors', active ? 'text-primary' : 'text-faint', deleted && 'line-through')}>
                          {v.vendor_code || '—'}
                        </Td>
                        <Td className={cn('transition-opacity duration-200', !active && 'opacity-60')}>
                          <p className={cn('font-medium text-ink whitespace-nowrap', deleted && 'line-through decoration-faint')}>{v.name}</p>
                          <p className="text-xs text-muted font-mono">{v.phone}</p>
                        </Td>
                        <Td onClick={e => e.stopPropagation()}>
                          {deleted ? (
                            <div className="whitespace-nowrap">
                              <Badge tone="danger" dot>Deleted</Badge>
                              {v.deleted_at && <p className="text-[11px] text-muted mt-1">on {formatDate(String(v.deleted_at).slice(0, 10))}</p>}
                            </div>
                          ) : (
                            <div className="flex items-center gap-2 whitespace-nowrap">
                              <Switch size="sm" checked={active} disabled={toggling === v.id} onChange={next => toggleActive(v, next)} />
                              <span key={String(active)} className="tf-fade-in">
                                <Badge tone={active ? 'success' : 'neutral'} dot>{active ? 'Active' : 'Inactive'}</Badge>
                              </span>
                            </div>
                          )}
                        </Td>
                        <Td align="right" className="tabular-nums">{v.purchase_count}</Td>
                        <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(v.total_purchase)}</Td>
                        <Td align="right" className="font-semibold text-success tabular-nums whitespace-nowrap">{money(v.total_paid)}</Td>
                        <Td align="right" className="whitespace-nowrap">
                          {v.due > 0
                            ? <span className="font-semibold text-danger tabular-nums">{money(v.due)}</span>
                            : <Badge tone="success" dot>Clear</Badge>}
                        </Td>
                        <Td className="text-muted whitespace-nowrap">{v.last_purchase_date ? formatDate(v.last_purchase_date) : '—'}</Td>
                        <Td align="right" onClick={e => e.stopPropagation()}>
                          <div className="flex items-center justify-end gap-1">
                            <ButtonLink href={`/vendors/${v.id}`} size="xs" variant="secondary">View</ButtonLink>
                            {!deleted && (
                              <>
                                <IconButton icon={Pencil} label="Edit vendor" size="sm" onClick={() => setEditing(v)} />
                                <IconButton icon={Trash2} label="Delete vendor" size="sm" variant="danger" onClick={() => setToDelete(v)} />
                              </>
                            )}
                          </div>
                        </Td>
                      </Tr>
                    );
                  })}
                </TBody>
              </TableWrap>
            </div>
          )}
          </div>
        </Card>
      </PageBody>

      <VendorFormModal open={vendorOpen} onClose={() => setVendorOpen(false)} onSaved={reload} />
      <VendorFormModal open={!!editing} vendor={editing} onClose={() => setEditing(null)} onSaved={reload} />
      <PurchaseFormModal open={purchaseOpen} onClose={() => setPurchaseOpen(false)} onSaved={reload} />

      <ConfirmDialog
        open={!!toDelete}
        onClose={() => !deleting && setToDelete(null)}
        onConfirm={confirmDelete}
        loading={deleting}
        tone="danger"
        title={`Delete ${toDelete?.name ?? 'vendor'}?`}
        confirmLabel="Delete vendor"
        message={
          <>
            <span className="font-mono font-semibold">{toDelete?.vendor_code}</span> will be marked as deleted and
            <strong> can’t be restored or edited</strong>. It stays in the list (Deleted tab) with its purchase and payment history.
            {toDelete && toDelete.due > 0 && (
              <span className="block mt-2 text-danger font-medium">This vendor still has {money(toDelete.due)} due.</span>
            )}
            <span className="block mt-2 text-muted">Want to keep it for later? Switch it to Inactive instead.</span>
          </>
        }
      />
    </div>
  );
}

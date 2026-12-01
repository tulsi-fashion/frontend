'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Truck, RefreshCw, Package, Wallet, AlertCircle, CheckCircle2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { money, formatDate } from '../../../lib/utils';
import { VendorRow } from '../../../types';
import {
  PageHeader, PageBody, Card, Button, ButtonLink, IconButton, SearchInput, StatCard, Badge,
  EmptyState, SkeletonRows, TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';
import PurchaseFormModal from '../../../components/vendors/PurchaseFormModal';

export default function VendorsPage() {
  const router = useRouter();
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [purchaseOpen, setPurchaseOpen] = useState(false);

  const load = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const res = await api.get(`/api/vendors?search=${encodeURIComponent(q)}`);
      setVendors(res?.success?.data?.vendors || []);
    } catch {
      showToast('Failed to load vendors', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  const totals = vendors.reduce(
    (a, v) => ({ purchase: a.purchase + v.total_purchase, paid: a.paid + v.total_paid, due: a.due + v.due }),
    { purchase: 0, paid: 0, due: 0 }
  );

  return (
    <div>
      <PageHeader
        title="Vendors"
        subtitle="Suppliers, purchases and outstanding dues"
        actions={<Button icon={Plus} onClick={() => setPurchaseOpen(true)}>New purchase</Button>}
      />
      <PageBody>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Vendors" value={vendors.length} icon={Truck} tone="primary" loading={loading} />
          <StatCard label="Total purchased" value={money(totals.purchase)} icon={Package} tone="neutral" loading={loading} />
          <StatCard label="Total paid" value={money(totals.paid)} icon={Wallet} tone="success" loading={loading} />
          <StatCard
            label="Total due"
            value={totals.due > 0 ? money(totals.due) : 'Clear'}
            icon={totals.due > 0 ? AlertCircle : CheckCircle2}
            tone={totals.due > 0 ? 'danger' : 'success'}
            loading={loading}
          />
        </div>

        <Card padding="none">
          <div className="flex items-center gap-2 px-4 sm:px-5 py-4 border-b border-line-soft">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search by vendor name or mobile…"
              wrapperClassName="flex-1 min-w-0 sm:max-w-md"
            />
            <IconButton icon={RefreshCw} label="Refresh" variant="secondary" onClick={() => load(search)} />
          </div>

          {loading ? (
            <SkeletonRows rows={5} className="p-4 sm:p-5" />
          ) : vendors.length === 0 ? (
            <EmptyState
              icon={Truck}
              title={search ? 'No vendors match your search' : 'No vendors yet'}
              description={search ? 'Try a different name or mobile number.' : 'Record a purchase to add a vendor automatically.'}
              action={!search && <Button icon={Plus} onClick={() => setPurchaseOpen(true)}>New purchase</Button>}
            />
          ) : (
            <div className="tf-fade-in">
              <TableWrap flush>
                <THead>
                  <Th>Vendor</Th>
                  <Th align="right">Purchases</Th>
                  <Th align="right">Total</Th>
                  <Th align="right">Paid</Th>
                  <Th align="right">Due</Th>
                  <Th>Last purchase</Th>
                  <Th align="right"><span className="sr-only">Actions</span></Th>
                </THead>
                <TBody>
                  {vendors.map(v => (
                    <Tr key={v.id} onClick={() => router.push(`/vendors/${v.id}`)} className="tf-list-in">
                      <Td>
                        <p className="font-medium text-ink whitespace-nowrap">{v.name}</p>
                        <p className="text-xs text-muted font-mono">{v.phone}</p>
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
                      <Td align="right">
                        <ButtonLink href={`/vendors/${v.id}`} size="xs" variant="secondary" onClick={e => e.stopPropagation()}>
                          View
                        </ButtonLink>
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </TableWrap>
            </div>
          )}
        </Card>
      </PageBody>

      <PurchaseFormModal open={purchaseOpen} onClose={() => setPurchaseOpen(false)} onSaved={() => load(search)} />
    </div>
  );
}

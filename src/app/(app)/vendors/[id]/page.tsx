'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  Plus, IndianRupee, Pencil, Trash2, Lock, ImageIcon, Package, ChevronRight, Phone, Truck, Wallet, AlertCircle, CheckCircle2, CheckCircle,
} from 'lucide-react';
import { api } from '../../../../lib/api';
import { money, formatDate, today, cn } from '../../../../lib/utils';
import { PAY_METHODS, Vendor, VendorPurchase } from '../../../../types';
import {
  PageHeader, PageBody, Card, CardHeader, Badge, Button, IconButton, Input, Textarea, Switch, Field, FormGrid, StatCard, StatusBadge,
  EmptyState, Skeleton, Alert, Modal, ConfirmDialog, Select, DatePicker, TableWrap, THead, Th, TBody, Tr, Td, TEmpty, showToast,
} from '../../../../components/ui';
import PurchaseFormModal from '../../../../components/vendors/PurchaseFormModal';
import ImageUpload from '../../../../components/ui/ImageUpload';

interface Detail {
  vendor: Vendor;
  summary: { total_purchase: number; total_paid: number; due: number; purchase_count: number };
  purchases: VendorPurchase[];
}

type ConfirmDel = { kind: 'purchase' | 'payment'; id: string; label: string };

export default function VendorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<Detail | null>(null);
  const [loading, setLoading] = useState(true);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  // The purchase whose own history is open (looked up from fresh data so it updates after a payment)
  const [viewId, setViewId] = useState<string | null>(null);
  const [payFor, setPayFor] = useState<VendorPurchase | null>(null);
  const [pay, setPay] = useState({ amount: '', payment_method: 'Cash', date: '', notes: '', receipt_url: '' });
  const [paySaving, setPaySaving] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [edit, setEdit] = useState({ name: '', phone: '', vendor_code: '', notes: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<ConfirmDel | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusSaving, setStatusSaving] = useState(false);
  const [vendorDelOpen, setVendorDelOpen] = useState(false);
  const [vendorDeleting, setVendorDeleting] = useState(false);

  const load = useCallback(() =>
    api.get(`/api/vendors/${id}`)
      .then(res => {
        const d = res?.success?.data;
        if (!d?.vendor) { showToast(res?.error?.message || 'Vendor not found', 'error'); router.replace('/vendors'); return; }
        setData(d);
      })
      .catch(() => showToast('Failed to load vendor', 'error'))
      .finally(() => setLoading(false)),
  [id, router]);

  useEffect(() => { load(); }, [load]);

  const viewing = data?.purchases.find(p => p.id === viewId) || null;
  // keep showing the last purchase while the modal's close animation plays
  const [lastViewed, setLastViewed] = useState<VendorPurchase | null>(null);
  if (viewing && viewing !== lastViewed) setLastViewed(viewing);
  const shown = viewing || lastViewed;

  // same trick for the pay / delete / photo dialogs so their content stays during the exit animation
  const [lastPay, setLastPay] = useState<VendorPurchase | null>(null);
  if (payFor && payFor !== lastPay) setLastPay(payFor);
  const payShown = payFor || lastPay;
  const [lastDel, setLastDel] = useState<ConfirmDel | null>(null);
  if (confirmDel && confirmDel !== lastDel) setLastDel(confirmDel);
  const delShown = confirmDel || lastDel;
  const [lastPhoto, setLastPhoto] = useState<string | null>(null);
  if (photo && photo !== lastPhoto) setLastPhoto(photo);
  const photoShown = photo || lastPhoto;

  function openPay(purchase: VendorPurchase) {
    setPayFor(purchase);
    setPay({ amount: String(purchase.due), payment_method: 'Cash', date: today(), notes: '', receipt_url: '' });
  }

  async function savePayment() {
    if (!payFor) return;
    const amount = Number(pay.amount) || 0;
    if (amount <= 0) { showToast('Enter an amount', 'error'); return; }
    if (amount > payFor.due) { showToast(`Amount is more than due (${money(payFor.due)})`, 'error'); return; }
    setPaySaving(true);
    try {
      const res = await api.post(`/api/vendors/${id}/payments`, {
        amount, payment_method: pay.payment_method, date: pay.date || today(), notes: pay.notes.trim() || undefined,
        receipt_url: pay.receipt_url || undefined,
        purchase_id: payFor.id,
      });
      if (!res?.success) { showToast(res?.error?.message || 'Failed to save payment', 'error'); return; }
      showToast(`Paid ${money(amount)} for ${payFor.item_name}`);
      setPayFor(null);
      load();
    } catch {
      showToast('Failed to save payment', 'error');
    } finally {
      setPaySaving(false);
    }
  }

  function openEdit() {
    if (!data) return;
    setEdit({ name: data.vendor.name, phone: data.vendor.phone, vendor_code: data.vendor.vendor_code || '', notes: data.vendor.notes || '' });
    setEditOpen(true);
  }

  async function saveEdit() {
    if (!edit.name.trim()) { showToast('Name is required', 'error'); return; }
    if (!/^\d{10}$/.test(edit.phone)) { showToast('Mobile must be 10 digits', 'error'); return; }
    setEditSaving(true);
    try {
      const res = await api.put(`/api/vendors/${id}`, { name: edit.name.trim(), phone: edit.phone, notes: edit.notes });
      if (!res?.success) { showToast(res?.error?.message || 'Failed to update vendor', 'error'); return; }
      showToast('Vendor updated');
      setEditOpen(false);
      load();
    } catch {
      showToast('Failed to update vendor', 'error');
    } finally {
      setEditSaving(false);
    }
  }

  async function setActive(next: boolean) {
    setStatusSaving(true);
    try {
      const res = await api.patch(`/api/vendors/${id}/status`, { is_active: next });
      if (!res?.success) { showToast(res?.error?.message || 'Failed to update status', 'error'); return; }
      showToast(next ? 'Vendor activated' : 'Vendor deactivated');
      load();
    } catch {
      showToast('Failed to update status', 'error');
    } finally {
      setStatusSaving(false);
    }
  }

  async function deleteVendor() {
    setVendorDeleting(true);
    try {
      const res = await api.delete(`/api/vendors/${id}`);
      if (!res?.success) { showToast(res?.error?.message || 'Failed to delete vendor', 'error'); return; }
      showToast('Vendor deleted');
      router.replace('/vendors');
    } catch {
      showToast('Failed to delete vendor', 'error');
    } finally {
      setVendorDeleting(false);
    }
  }

  async function doDelete() {
    if (!confirmDel) return;
    setDeleting(true);
    try {
      const path = confirmDel.kind === 'purchase' ? `/api/vendors/purchases/${confirmDel.id}` : `/api/vendors/payments/${confirmDel.id}`;
      const res = await api.delete(path);
      if (!res?.success) { showToast(res?.error?.message || 'Delete failed', 'error'); return; }
      showToast(confirmDel.kind === 'purchase' ? 'Purchase deleted' : 'Payment deleted');
      if (confirmDel.kind === 'purchase') setViewId(null);
      setConfirmDel(null);
      load();
    } catch {
      showToast('Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  }

  if (loading || !data) {
    return (
      <div>
        <PageHeader title="Vendor" back={{ href: '/vendors', label: 'Vendors' }} />
        <PageBody>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map(i => <StatCard key={i} label="" value="" loading />)}
          </div>
          <Skeleton className="h-80 rounded-2xl" />
        </PageBody>
      </div>
    );
  }

  const { vendor, summary, purchases } = data;
  const isDeleted = !!vendor.is_deleted; // deleted vendors open read-only
  const isActive = !isDeleted && vendor.is_active !== false;
  const payAmount = Number(pay.amount);

  return (
    <div>
      <PageHeader
        back={{ href: '/vendors', label: 'Vendors' }}
        title={vendor.name}
        subtitle={
          <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            {vendor.vendor_code && <Badge tone="primary">{vendor.vendor_code}</Badge>}
            <span key={isDeleted ? 'deleted' : String(isActive)} className="tf-fade-in">
              {isDeleted
                ? <Badge tone="danger" dot>Deleted</Badge>
                : <Badge tone={isActive ? 'success' : 'neutral'} dot>{isActive ? 'Active' : 'Inactive'}</Badge>}
            </span>
            <span className="inline-flex items-center gap-1.5 font-mono"><Phone className="w-3.5 h-3.5 text-faint" />+91 {vendor.phone}</span>
            {vendor.notes && <span className="text-muted">{vendor.notes}</span>}
          </span>
        }
        actions={!isDeleted && (
          <>
            <Switch checked={isActive} disabled={statusSaving} onChange={setActive} label={isActive ? 'Active' : 'Inactive'} />
            <Button variant="secondary" icon={Pencil} onClick={openEdit}>Edit</Button>
            <IconButton icon={Trash2} label="Delete vendor" variant="danger" onClick={() => setVendorDelOpen(true)} />
            <Button icon={Plus} onClick={() => setPurchaseOpen(true)} disabled={!isActive}>New purchase</Button>
          </>
        )}
      />

      <PageBody className="max-w-6xl">
        {isDeleted && (
          <div className="tf-drop-in">
            <Alert tone="danger">
              This vendor was deleted{vendor.deleted_at ? ` on ${formatDate(String(vendor.deleted_at).slice(0, 10))}` : ''}. Its history is shown read-only — it can’t be restored, edited or paid.
            </Alert>
          </div>
        )}
        {!isDeleted && !isActive && (
          <div className="tf-drop-in">
            <Alert tone="warning">This vendor is inactive — it won’t appear when recording new purchases. You can still pay its dues. Switch it on to buy from it again.</Alert>
          </div>
        )}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tf-fade-in">
          <StatCard label="Purchases" value={summary.purchase_count} icon={Truck} tone="primary" />
          <StatCard label="Total purchased" value={money(summary.total_purchase)} icon={Package} tone="neutral" />
          <StatCard label="Paid" value={money(summary.total_paid)} icon={Wallet} tone="success" />
          <StatCard
            label="Remaining due"
            value={summary.due > 0 ? money(summary.due) : 'Clear'}
            icon={summary.due > 0 ? AlertCircle : CheckCircle2}
            tone={summary.due > 0 ? 'danger' : 'success'}
          />
        </div>

        {/* Purchases — each is its own stock entry with its own payments */}
        <Card padding="none">
          <CardHeader
            bordered
            icon={Package}
            title={`Purchases (${purchases.length})`}
            description="Click a purchase to see its payments"
          />

          {purchases.length === 0 ? (
            <EmptyState
              icon={Package}
              title="No purchases yet"
              description="Record the first purchase from this vendor."
              action={isActive && <Button icon={Plus} onClick={() => setPurchaseOpen(true)}>New purchase</Button>}
            />
          ) : (
            <ul className="divide-y divide-line-soft">
              {purchases.map(p => (
                <li
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setViewId(p.id)}
                  onKeyDown={e => { if (e.key === 'Enter') setViewId(p.id); }}
                  className="group flex gap-4 px-4 sm:px-5 py-4 hover:bg-soft cursor-pointer transition-colors focus-visible:outline-none focus-visible:bg-soft tf-list-in last:rounded-b-2xl"
                >
                  <Thumb urls={p.photo_urls} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">{p.item_name}</p>
                        <p className="text-xs text-muted mt-0.5">{formatDate(p.date)} · {p.qty} pcs</p>
                      </div>
                      <div className="text-right shrink-0 flex flex-col items-end gap-1">
                        <p className="font-bold text-ink tabular-nums">{money(p.total_cost)}</p>
                        <StatusBadge status={p.status} />
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 mt-2.5 flex-wrap">
                      <span className="text-xs text-muted">
                        Paid <span className="font-semibold text-success tabular-nums">{money(p.paid)}</span>
                        {p.due > 0 && <> · Due <span className="font-semibold text-danger tabular-nums">{money(p.due)}</span></>}
                        <span className="text-faint"> · {p.history.length} payment{p.history.length === 1 ? '' : 's'}</span>
                      </span>
                      <div className="flex items-center gap-1.5 ml-auto">
                        {p.due > 0 && !isDeleted && (
                          <Button size="xs" icon={IndianRupee} onClick={e => { e.stopPropagation(); openPay(p); }}>
                            Pay
                          </Button>
                        )}
                        <ChevronRight className="w-4 h-4 text-faint group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </PageBody>

      <PurchaseFormModal open={purchaseOpen} onClose={() => setPurchaseOpen(false)} onSaved={() => load()} vendor={vendor} />

      {/* One purchase: its own paid / due and payment history */}
      <Modal
        open={!!viewing}
        onClose={() => setViewId(null)}
        title={shown?.item_name || 'Purchase'}
        description={shown ? `${formatDate(shown.date)} · ${shown.qty} pcs` : undefined}
        size="4xl"
        footer={shown && !isDeleted && (
          <>
            <Button
              variant="danger-soft"
              icon={Trash2}
              className="mr-auto"
              onClick={() => setConfirmDel({ kind: 'purchase', id: shown.id, label: `${shown.item_name} (${money(shown.total_cost)})` })}
            >
              Delete purchase
            </Button>
            {shown.due > 0 && (
              <Button icon={IndianRupee} onClick={() => openPay(shown)}>Pay for this purchase</Button>
            )}
          </>
        )}
      >
        {shown && (
          <div className="space-y-5">
            <div className="flex gap-3 items-start flex-wrap">
              {shown.photo_urls?.length ? (
                <div className="flex gap-2 flex-wrap">
                  {shown.photo_urls.map((u, i) => (
                    <button
                      key={u + i}
                      onClick={() => setPhoto(u)}
                      aria-label="View photo"
                      className="w-16 h-16 rounded-lg overflow-hidden border border-line hover:ring-2 hover:ring-primary/40 transition-all"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : <Thumb urls={[]} />}
              <div className="text-sm min-w-0 flex-1">
                <StatusBadge status={shown.status} />
                {shown.notes && <p className="text-[13px] text-muted mt-1.5">{shown.notes}</p>}
              </div>
            </div>

            <div className="grid grid-cols-3 rounded-xl border border-line bg-soft divide-x divide-line overflow-hidden">
              <MiniStat label="Total" value={money(shown.total_cost)} />
              <MiniStat label="Paid" value={money(shown.paid)} tone="success" />
              <MiniStat label="Due" value={shown.due > 0 ? money(shown.due) : 'Clear'} tone={shown.due > 0 ? 'danger' : 'success'} filled />
            </div>

            <div>
              <h3 className="text-sm font-semibold text-ink mb-3">Payment history</h3>
              <TableWrap>
                <THead>
                  <Th>Date</Th>
                  <Th>Method</Th>
                  <Th>Note</Th>
                  <Th align="right">Paid</Th>
                  <Th align="right">Remaining</Th>
                  <Th align="right"><span className="sr-only">Actions</span></Th>
                </THead>
                <TBody>
                  {/* Opening row: the purchase itself */}
                  <tr className="bg-soft">
                    <Td className="whitespace-nowrap">{formatDate(shown.date)}</Td>
                    <Td className="text-muted">—</Td>
                    <Td className="text-muted whitespace-nowrap">Purchased · {shown.qty} pcs</Td>
                    <Td align="right" className="text-muted">—</Td>
                    <Td align="right" className="font-semibold text-danger tabular-nums whitespace-nowrap">{money(shown.total_cost)}</Td>
                    <Td />
                  </tr>
                  {shown.history.map((h, idx) => (
                    <Tr key={h.payment_id + idx} className="tf-list-in">
                      <Td className="whitespace-nowrap">{formatDate(h.date)}</Td>
                      <Td className="whitespace-nowrap">{h.payment_method}</Td>
                      <Td className="text-muted min-w-40">
                        {[h.notes, !h.direct ? `From general payment${h.full_amount !== h.amount ? ` of ${money(h.full_amount)}` : ''}` : null].filter(Boolean).join(' · ') || '—'}
                      </Td>
                      <Td align="right" className="font-semibold text-success tabular-nums whitespace-nowrap">{money(h.amount)}</Td>
                      <Td align="right" className="tabular-nums whitespace-nowrap">
                        {h.balance_after <= 0
                          ? <span className="inline-flex items-center gap-1 font-semibold text-success"><CheckCircle className="w-3.5 h-3.5" />Paid</span>
                          : <span className="font-semibold text-danger">{money(h.balance_after)}</span>}
                      </Td>
                      <Td align="right" className="whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          {h.receipt_url && (
                            <IconButton icon={ImageIcon} label="View payment proof" size="sm" onClick={() => setPhoto(h.receipt_url!)} />
                          )}
                          {!isDeleted && <IconButton
                            icon={Trash2}
                            label="Delete payment"
                            size="sm"
                            variant="danger"
                            onClick={() => setConfirmDel({ kind: 'payment', id: h.payment_id, label: `Payment of ${money(h.full_amount)} on ${formatDate(h.date)}` })}
                          />}
                        </div>
                      </Td>
                    </Tr>
                  ))}
                  {shown.history.length === 0 && (
                    <TEmpty colSpan={6}>
                      <p className="py-6 text-center text-[13px] text-muted">No payments yet for this purchase</p>
                    </TEmpty>
                  )}
                </TBody>
              </TableWrap>
            </div>
          </div>
        )}
      </Modal>

      {/* Pay one purchase */}
      <Modal
        open={!!payFor}
        onClose={() => setPayFor(null)}
        title={payShown ? `Pay for ${payShown.item_name}` : 'Payment'}
        description={payShown ? `${formatDate(payShown.date)} · ${payShown.qty} pcs · Total ${money(payShown.total_cost)} · Paid ${money(payShown.paid)}` : undefined}
        icon={IndianRupee}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setPayFor(null)} disabled={paySaving}>Cancel</Button>
            <Button onClick={savePayment} loading={paySaving}>{paySaving ? 'Saving…' : 'Save payment'}</Button>
          </>
        }
      >
        {payShown && (
          <div className="space-y-4">
            <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-danger-soft border border-danger-line">
              <span className="text-[13px] font-medium text-danger">Due on this purchase</span>
              <span className="text-lg font-bold text-danger tabular-nums">{money(payShown.due)}</span>
            </div>
            <Field
              label="Amount"
              hint={payAmount > 0 && payAmount < payShown.due
                ? <span className="tf-fade-in">Remaining after this: <span className="font-semibold text-danger tabular-nums">{money(payShown.due - payAmount)}</span></span>
                : undefined}
            >
              <Input
                type="number" min="0" step="0.01" inputMode="decimal" prefix="₹" value={pay.amount}
                onFocus={e => e.target.select()}
                onChange={e => setPay(p => ({ ...p, amount: e.target.value }))}
                className="text-right font-semibold tabular-nums"
              />
            </Field>
            <FormGrid cols={2}>
              <Field label="Date">
                <DatePicker value={pay.date} onChange={v => setPay(p => ({ ...p, date: v }))} clearable={false} max={today()} />
              </Field>
              <Field label="Method">
                <Select value={pay.payment_method} onChange={v => setPay(p => ({ ...p, payment_method: v }))} options={PAY_METHODS.map(m => ({ value: m, label: m }))} searchable={false} />
              </Field>
            </FormGrid>
            <Field label="Note">
              <Input value={pay.notes} onChange={e => setPay(p => ({ ...p, notes: e.target.value.slice(0, 500) }))} placeholder="Optional" />
            </Field>
            <ImageUpload
              label="Payment Proof (optional)"
              folder="vendors"
              existingUrls={pay.receipt_url ? [pay.receipt_url] : []}
              onChange={url => setPay(p => ({ ...p, receipt_url: url }))}
              onRemoveExisting={() => setPay(p => ({ ...p, receipt_url: '' }))}
            />
          </div>
        )}
      </Modal>

      {/* Edit vendor */}
      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit vendor"
        icon={Pencil}
        size="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditOpen(false)} disabled={editSaving}>Cancel</Button>
            <Button onClick={saveEdit} loading={editSaving}>{editSaving ? 'Saving…' : 'Save changes'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Name" required>
            <Input value={edit.name} onChange={e => setEdit(v => ({ ...v, name: e.target.value.slice(0, 100) }))} />
          </Field>
          <Field label="Vendor code" hint="Set when the vendor was added — it can’t be changed">
            <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-line bg-soft text-sm font-mono font-semibold text-ink-2">
              <Lock className="w-3.5 h-3.5 text-faint" />
              {edit.vendor_code || '—'}
            </div>
          </Field>
          <Field label="Mobile no." required>
            <Input
              value={edit.phone}
              inputMode="numeric"
              prefix="+91"
              className="pl-11! tabular-nums"
              onChange={e => setEdit(v => ({ ...v, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
            />
          </Field>
          <Field label="Notes">
            <Textarea
              value={edit.notes}
              rows={3}
              onChange={e => setEdit(v => ({ ...v, notes: e.target.value.slice(0, 1000) }))}
              className="resize-none"
              placeholder="Address, GST no, bank details…"
            />
          </Field>
        </div>
      </Modal>

      {/* Delete vendor (soft delete, no restore) */}
      <ConfirmDialog
        open={vendorDelOpen}
        onClose={() => !vendorDeleting && setVendorDelOpen(false)}
        onConfirm={deleteVendor}
        loading={vendorDeleting}
        tone="danger"
        title={`Delete ${vendor.name}?`}
        confirmLabel="Delete vendor"
        message={
          <>
            <span className="font-mono font-semibold">{vendor.vendor_code}</span> will be removed from the app and
            <strong> can’t be restored</strong>. Its purchase and payment records are kept.
            {summary.due > 0 && <span className="block mt-2 text-danger font-medium">This vendor still has {money(summary.due)} due.</span>}
            <span className="block mt-2 text-muted">Want to keep it for later? Switch it to Inactive instead.</span>
          </>
        }
      />

      {/* Delete confirmation */}
      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={doDelete}
        loading={deleting}
        title={delShown?.kind === 'purchase' ? 'Delete purchase?' : 'Delete payment?'}
        confirmLabel="Delete"
        message={delShown && (
          <>
            <span className="font-semibold text-ink">{delShown.label}</span> will be removed permanently.
            {delShown.kind === 'purchase' && ' Payments made for this purchase are removed too.'}
          </>
        )}
      >
        {delShown?.kind === 'purchase' && (
          <Alert tone="warning">This also removes the purchase from the vendor&apos;s totals.</Alert>
        )}
      </ConfirmDialog>

      {/* Photo viewer */}
      <Modal open={!!photo} onClose={() => setPhoto(null)} title="Photo" icon={ImageIcon} size="2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photoShown && <img src={photoShown} alt="" className="w-full max-h-[70vh] object-contain rounded-lg bg-subtle" />}
      </Modal>
    </div>
  );
}

function Thumb({ urls }: { urls: string[] }) {
  return (
    <div className="relative w-16 h-16 rounded-xl overflow-hidden border border-line bg-subtle shrink-0 flex items-center justify-center">
      {urls?.length ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urls[0]} alt="" className="w-full h-full object-cover" />
          {urls.length > 1 && (
            <span className="absolute bottom-1 right-1 px-1.5 rounded-md bg-ink/70 text-white text-[10px] font-semibold tabular-nums">+{urls.length - 1}</span>
          )}
        </>
      ) : <ImageIcon className="w-5 h-5 text-faint" />}
    </div>
  );
}

/** Compact total / paid / due cell used inside the purchase dialog. */
function MiniStat({ label, value, tone, filled }: { label: string; value: string; tone?: 'success' | 'danger'; filled?: boolean }) {
  const fg = tone === 'success' ? 'text-success' : tone === 'danger' ? 'text-danger' : 'text-ink';
  const bg = filled ? (tone === 'danger' ? 'bg-danger-soft' : tone === 'success' ? 'bg-success-soft' : '') : '';
  return (
    <div className={cn('px-3 py-3 text-center min-w-0 transition-colors duration-200', bg)}>
      <p className={cn('text-xs font-medium', filled ? fg : 'text-muted')}>{label}</p>
      <p className={cn('text-base sm:text-lg font-bold tabular-nums mt-0.5 truncate', fg)}>{value}</p>
    </div>
  );
}

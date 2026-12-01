'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Plus, IndianRupee, Pencil, Trash2, ImageIcon, Package, ChevronRight } from 'lucide-react';
import { api } from '../../../../lib/api';
import { money, formatDate, today } from '../../../../lib/utils';
import { PAY_METHODS, Vendor, VendorPurchase } from '../../../../types';
import { showToast } from '../../../../components/ui/Toast';
import TopBar from '../../../../components/layout/TopBar';
import Modal from '../../../../components/ui/Modal';
import Select from '../../../../components/ui/Select';
import DatePicker from '../../../../components/ui/DatePicker';
import PurchaseFormModal from '../../../../components/vendors/PurchaseFormModal';
import ImageUpload from '../../../../components/ui/ImageUpload';

interface Detail {
  vendor: Vendor;
  summary: { total_purchase: number; total_paid: number; due: number; purchase_count: number };
  purchases: VendorPurchase[];
}

const input = 'w-full px-3 py-2.5 rounded-lg border border-[#e5e9f0] text-sm focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59]';
const labelCls = 'block text-xs font-bold text-[#798397] uppercase tracking-wide mb-1.5';
const STATUS_CLS: Record<string, string> = {
  paid: 'bg-[#e6f5eb] text-[#16804a]',
  partial: 'bg-[#fff8e8] text-[#a55b00]',
  due: 'bg-[#fff0f1] text-[#b32642]',
};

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
  const [edit, setEdit] = useState({ name: '', phone: '', notes: '' });
  const [editSaving, setEditSaving] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<{ kind: 'purchase' | 'payment'; id: string; label: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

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
    setEdit({ name: data.vendor.name, phone: data.vendor.phone, notes: data.vendor.notes || '' });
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
        <TopBar title="Vendor" />
        <div className="p-6 space-y-4">
          <div className="h-28 bg-[#f5f7fb] rounded-xl animate-pulse" />
          <div className="h-80 bg-[#f5f7fb] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  const { vendor, summary, purchases } = data;

  return (
    <div>
      <TopBar title={vendor.name} />
      <div className="p-6 space-y-5 max-w-6xl">
        <Link href="/vendors" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#798397] hover:text-[#20283b] transition-colors">
          <ArrowLeft className="w-4 h-4" /> All Vendors
        </Link>

        {/* Vendor header */}
        <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-5 tf-fade-in">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <h2 className="text-xl font-bold text-[#20283b]">{vendor.name}</h2>
              <p className="text-sm text-[#798397] font-mono">+91 {vendor.phone}</p>
              {vendor.notes && <p className="text-sm text-[#798397] mt-1">{vendor.notes}</p>}
            </div>
            <div className="flex gap-2 flex-wrap">
              <button onClick={openEdit} className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#e5e9f0] hover:bg-[#f5f7fb] text-[#20283b] text-sm font-semibold rounded-lg transition-colors">
                <Pencil className="w-4 h-4" /> Edit
              </button>
              <button onClick={() => setPurchaseOpen(true)} className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#237a59] hover:bg-[#1d6649] text-white text-sm font-semibold rounded-lg transition-all duration-150 active:scale-95">
                <Plus className="w-4 h-4" /> New Purchase
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
            <Stat label="Purchases" value={String(summary.purchase_count)} tone="blue" />
            <Stat label="Total Purchased" value={money(summary.total_purchase)} />
            <Stat label="Paid" value={money(summary.total_paid)} tone="green" />
            <Stat label="Remaining Due" value={summary.due > 0 ? money(summary.due) : 'Clear'} tone={summary.due > 0 ? 'red' : 'green'} />
          </div>
        </div>

        {/* Purchases — each is its own stock entry with its own payments */}
        <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-[#20283b] flex items-center gap-2">
              <Package className="w-4 h-4 text-[#798397]" /> Purchases ({purchases.length})
            </h3>
            <p className="text-xs text-[#798397] hidden sm:block">Click a purchase to see its payments</p>
          </div>

          {purchases.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#798397]">No purchases yet</p>
          ) : (
            <div className="space-y-3">
              {purchases.map(p => (
                <div
                  key={p.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setViewId(p.id)}
                  onKeyDown={e => { if (e.key === 'Enter') setViewId(p.id); }}
                  className="group flex gap-4 p-4 rounded-xl border border-[#e5e9f0] hover:border-[#237a59]/40 hover:bg-[#fbfcfd] cursor-pointer transition-all duration-150 active:scale-[0.995]"
                >
                  <Thumb urls={p.photo_urls} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-[#20283b] truncate">{p.item_name}</p>
                        <p className="text-xs text-[#798397]">{formatDate(p.date)} · {p.qty} pcs</p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-black text-[#20283b] tabular-nums">{money(p.total_cost)}</p>
                        <span className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${STATUS_CLS[p.status]}`}>{p.status.toUpperCase()}</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between gap-3 mt-2 text-xs">
                      <span className="text-[#798397]">
                        Paid <span className="font-semibold text-[#16804a] tabular-nums">{money(p.paid)}</span>
                        {p.due > 0 && <> · Due <span className="font-bold text-[#b32642] tabular-nums">{money(p.due)}</span></>}
                        <span className="text-[#b0bac9]"> · {p.history.length} payment{p.history.length === 1 ? '' : 's'}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        {p.due > 0 && (
                          <button
                            onClick={e => { e.stopPropagation(); openPay(p); }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#3479e6] hover:bg-[#2a65c4] text-white text-xs font-semibold transition-all duration-150 active:scale-95"
                          >
                            <IndianRupee className="w-3.5 h-3.5" /> Pay
                          </button>
                        )}
                        <ChevronRight className="w-4 h-4 text-[#b0bac9] group-hover:text-[#237a59] group-hover:translate-x-0.5 transition-all" />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <PurchaseFormModal open={purchaseOpen} onClose={() => setPurchaseOpen(false)} onSaved={() => load()} vendor={vendor} />

      {/* One purchase: its own paid / due and payment history */}
      <Modal open={!!viewing} onClose={() => setViewId(null)} title={shown?.item_name || 'Purchase'} maxWidth="max-w-3xl">
        {shown && (
          <div className="space-y-5">
            <div className="flex gap-3 items-start">
              {shown.photo_urls?.length ? (
                <div className="flex gap-1.5 flex-wrap">
                  {shown.photo_urls.map((u, i) => (
                    <button key={u + i} onClick={() => setPhoto(u)} className="w-16 h-16 rounded-lg overflow-hidden border border-[#e5e9f0] hover:ring-2 hover:ring-[#237a59]/40 transition-all">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={u} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              ) : <Thumb urls={[]} />}
              <div className="text-sm">
                <p className="text-[#798397]">{formatDate(shown.date)} · {shown.qty} pcs</p>
                <span className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-bold ${STATUS_CLS[shown.status]}`}>{shown.status.toUpperCase()}</span>
                {shown.notes && <p className="text-xs text-[#798397] mt-1">{shown.notes}</p>}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Stat label="Total" value={money(shown.total_cost)} />
              <Stat label="Paid" value={money(shown.paid)} tone="green" />
              <Stat label="Due" value={shown.due > 0 ? money(shown.due) : 'Clear'} tone={shown.due > 0 ? 'red' : 'green'} />
            </div>

            {shown.due > 0 && (
              <button onClick={() => openPay(shown)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 bg-[#3479e6] hover:bg-[#2a65c4] text-white text-sm font-bold rounded-lg transition-all duration-150 active:scale-[0.98]">
                <IndianRupee className="w-4 h-4" /> Pay for this purchase
              </button>
            )}

            <div>
              <p className="text-xs font-bold text-[#798397] uppercase tracking-wide mb-3">Payment History</p>
              <div className="overflow-x-auto rounded-xl border border-[#e5e9f0]">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#f5f7fb] border-b border-[#e5e9f0]">
                      {['Date', 'Method', 'Note', 'Paid', 'Remaining', ''].map((h, i) => (
                        <th key={i} className={`px-3 py-3 text-[11px] font-bold text-[#798397] uppercase tracking-wide whitespace-nowrap ${i === 3 || i === 4 ? 'text-right' : 'text-left'}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f2f5]">
                    {/* Opening row: the purchase itself */}
                    <tr className="bg-[#fbfcfd]">
                      <td className="px-3 py-3 whitespace-nowrap">{formatDate(shown.date)}</td>
                      <td className="px-3 py-3 text-[#798397]">—</td>
                      <td className="px-3 py-3 text-[#798397]">Purchased · {shown.qty} pcs</td>
                      <td className="px-3 py-3 text-right text-[#798397]">—</td>
                      <td className="px-3 py-3 text-right font-bold text-[#b32642] tabular-nums">{money(shown.total_cost)}</td>
                      <td />
                    </tr>
                    {shown.history.map((h, idx) => (
                      <tr key={h.payment_id + idx} className="tf-fade-in">
                        <td className="px-3 py-3 whitespace-nowrap">{formatDate(h.date)}</td>
                        <td className="px-3 py-3">{h.payment_method}</td>
                        <td className="px-3 py-3 text-[#798397]">
                          {[h.notes, !h.direct ? `From general payment${h.full_amount !== h.amount ? ` of ${money(h.full_amount)}` : ''}` : null].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="px-3 py-3 text-right font-bold text-[#16804a] tabular-nums">{money(h.amount)}</td>
                        <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                          {h.balance_after <= 0
                            ? <span className="font-bold text-[#16804a]">Paid ✓</span>
                            : <span className="font-bold text-[#b32642]">{money(h.balance_after)}</span>}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          {h.receipt_url && (
                            <button onClick={() => setPhoto(h.receipt_url!)} className="p-1.5 rounded-lg text-[#798397] hover:bg-[#f5f7fb] hover:text-[#20283b] transition-colors" aria-label="View payment proof">
                              <ImageIcon className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            onClick={() => setConfirmDel({ kind: 'payment', id: h.payment_id, label: `Payment of ${money(h.full_amount)} on ${formatDate(h.date)}` })}
                            className="p-1.5 rounded-lg text-[#b32642] hover:bg-[#fff0f1] transition-colors" aria-label="Delete payment"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                    {shown.history.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-3 py-6 text-center text-xs text-[#798397]">No payments yet for this purchase</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <button
              onClick={() => setConfirmDel({ kind: 'purchase', id: shown.id, label: `${shown.item_name} (${money(shown.total_cost)})` })}
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 border border-[#f5c2c7] text-[#b32642] hover:bg-[#fff0f1] text-xs font-semibold rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete this purchase
            </button>
          </div>
        )}
      </Modal>

      {/* Pay one purchase */}
      <Modal open={!!payFor} onClose={() => setPayFor(null)} title={payFor ? `Pay for ${payFor.item_name}` : 'Payment'} maxWidth="max-w-md">
        {payFor && (
          <div className="space-y-4">
            <p className="text-xs text-[#798397]">{formatDate(payFor.date)} · {payFor.qty} pcs · Total {money(payFor.total_cost)} · Paid {money(payFor.paid)}</p>
            <div className="flex justify-between px-3 py-2.5 rounded-lg bg-[#fff0f1] border border-[#f5c2c7] text-sm">
              <span className="font-bold text-[#b32642]">Due on this purchase</span>
              <span className="font-black text-[#b32642] tabular-nums">{money(payFor.due)}</span>
            </div>
            <div>
              <label className={labelCls}>Amount (₹)</label>
              <input type="number" min="0" step="0.01" value={pay.amount} onFocus={e => e.target.select()}
                onChange={e => setPay(p => ({ ...p, amount: e.target.value }))} className={`${input} text-right font-bold tabular-nums`} />
              {Number(pay.amount) > 0 && Number(pay.amount) < payFor.due && (
                <p className="text-xs text-[#798397] mt-1 tf-fade-in">Remaining after this: <span className="font-bold text-[#b32642]">{money(payFor.due - Number(pay.amount))}</span></p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Date</label>
                <DatePicker value={pay.date} onChange={v => setPay(p => ({ ...p, date: v }))} clearable={false} max={today()} />
              </div>
              <div>
                <label className={labelCls}>Method</label>
                <Select value={pay.payment_method} onChange={v => setPay(p => ({ ...p, payment_method: v }))} options={PAY_METHODS.map(m => ({ value: m, label: m }))} searchable={false} />
              </div>
            </div>
            <div>
              <label className={labelCls}>Note</label>
              <input value={pay.notes} onChange={e => setPay(p => ({ ...p, notes: e.target.value.slice(0, 500) }))} placeholder="Optional" className={input} />
            </div>
            <ImageUpload
              label="Payment Proof (optional)"
              folder="vendors"
              existingUrls={pay.receipt_url ? [pay.receipt_url] : []}
              onChange={url => setPay(p => ({ ...p, receipt_url: url }))}
              onRemoveExisting={() => setPay(p => ({ ...p, receipt_url: '' }))}
            />
            <button onClick={savePayment} disabled={paySaving}
              className="w-full py-3 bg-[#3479e6] hover:bg-[#2a65c4] text-white font-bold rounded-xl text-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-50">
              {paySaving ? 'Saving…' : 'Save Payment'}
            </button>
          </div>
        )}
      </Modal>

      {/* Edit vendor */}
      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Vendor" maxWidth="max-w-md">
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Name</label>
            <input value={edit.name} onChange={e => setEdit(v => ({ ...v, name: e.target.value.slice(0, 100) }))} className={input} />
          </div>
          <div>
            <label className={labelCls}>Mobile No</label>
            <input value={edit.phone} inputMode="numeric" onChange={e => setEdit(v => ({ ...v, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))} className={input} />
          </div>
          <div>
            <label className={labelCls}>Notes</label>
            <textarea value={edit.notes} rows={3} onChange={e => setEdit(v => ({ ...v, notes: e.target.value.slice(0, 1000) }))} className={`${input} resize-none`} placeholder="Address, GST no, bank details…" />
          </div>
          <button onClick={saveEdit} disabled={editSaving}
            className="w-full py-3 bg-[#237a59] hover:bg-[#1d6649] text-white font-bold rounded-xl text-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-50">
            {editSaving ? 'Saving…' : 'Save Changes'}
          </button>
        </div>
      </Modal>

      {/* Delete confirmation */}
      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title={confirmDel?.kind === 'purchase' ? 'Delete Purchase?' : 'Delete Payment?'} maxWidth="max-w-sm">
        {confirmDel && (
          <div className="space-y-4">
            <p className="text-sm text-[#20283b]">
              <span className="font-semibold">{confirmDel.label}</span> will be removed permanently.
              {confirmDel.kind === 'purchase' && ' Payments made for this purchase are removed too.'}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setConfirmDel(null)} className="py-2.5 border border-[#e5e9f0] hover:bg-[#f5f7fb] rounded-lg text-sm font-semibold transition-colors">Cancel</button>
              <button onClick={doDelete} disabled={deleting} className="py-2.5 bg-[#b32642] hover:bg-[#962036] text-white rounded-lg text-sm font-semibold transition-colors disabled:opacity-50">
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Photo viewer */}
      <Modal open={!!photo} onClose={() => setPhoto(null)} title="Photo" maxWidth="max-w-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={photo} alt="" className="w-full max-h-[70vh] object-contain rounded-lg" />}
      </Modal>
    </div>
  );
}

function Thumb({ urls }: { urls: string[] }) {
  return (
    <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-[#e5e9f0] bg-[#f5f7fb] shrink-0 flex items-center justify-center">
      {urls?.length ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={urls[0]} alt="" className="w-full h-full object-cover" />
          {urls.length > 1 && <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-black/60 text-white text-[10px] font-bold">+{urls.length - 1}</span>}
        </>
      ) : <ImageIcon className="w-5 h-5 text-[#c3cad6]" />}
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'blue' | 'green' | 'red' }) {
  const bg = tone === 'blue' ? 'bg-[#eef3ff]' : tone === 'green' ? 'bg-[#eaf5ef]' : tone === 'red' ? 'bg-[#fff0f1]' : 'bg-[#f9fafb]';
  const fg = tone === 'blue' ? 'text-[#3479e6]' : tone === 'green' ? 'text-[#16804a]' : tone === 'red' ? 'text-[#b32642]' : 'text-[#20283b]';
  return (
    <div className={`rounded-xl p-3 ${bg}`}>
      <p className="text-[11px] font-bold text-[#798397] uppercase tracking-wide">{label}</p>
      <p className={`text-lg font-black mt-0.5 tabular-nums ${fg}`}>{value}</p>
    </div>
  );
}

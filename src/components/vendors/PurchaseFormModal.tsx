'use client';
import { useRef, useState } from 'react';
import Modal from '../ui/Modal';
import Select from '../ui/Select';
import DatePicker from '../ui/DatePicker';
import ImageUpload from '../ui/ImageUpload';
import { api } from '../../lib/api';
import { money, today } from '../../lib/utils';
import { showToast } from '../ui/Toast';
import { PAY_METHODS, Vendor, VendorRow } from '../../types';

const EMPTY = {
  vendor_phone: '', vendor_name: '', item_name: '', qty: '1', total_cost: '', date: '',
  amount_paid: '', payment_method: 'Cash', notes: '',
};

const input = 'w-full px-3 py-2.5 rounded-lg border border-[#e5e9f0] text-sm focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59] disabled:bg-[#f5f7fb] disabled:text-[#798397]';
const labelCls = 'block text-xs font-bold text-[#798397] uppercase tracking-wide mb-1.5';

/**
 * Record a purchase from a vendor. When `vendor` is given the vendor fields are locked;
 * otherwise the vendor is matched by mobile number, or created automatically on save.
 */
export default function PurchaseFormModal({ open, onClose, onSaved, vendor }: {
  open: boolean;
  onClose: () => void;
  onSaved: (vendorId: string) => void;
  vendor?: Vendor | null;
}) {
  const [form, setForm] = useState(EMPTY);
  const [photos, setPhotos] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [match, setMatch] = useState<VendorRow | null>(null);
  const [suggestions, setSuggestions] = useState<VendorRow[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const lookupId = useRef(0);

  // Reset the form each time the modal opens (state adjusted during render, not in an effect)
  const [wasOpen, setWasOpen] = useState(false);
  const [paidTouched, setPaidTouched] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm({ ...EMPTY, date: today(), vendor_phone: vendor?.phone || '', vendor_name: vendor?.name || '' });
      setPhotos([]);
      setPaidTouched(false);
      setMatch(null);
      setSuggestions([]);
    }
  }

  const set = (k: keyof typeof EMPTY, v: string) => setForm(f => ({ ...f, [k]: v }));
  const qty = Math.max(0, Math.floor(Number(form.qty) || 0));
  // Cost entered is the total for the whole purchase — not multiplied by qty
  const total = Math.round(Math.max(0, Number(form.total_cost) || 0) * 100) / 100;
  // Paid now defaults to the full total until the user edits it
  const paidStr = paidTouched ? form.amount_paid : (total ? String(total) : '');
  const paid = Math.max(0, Number(paidStr) || 0);
  const due = Math.max(0, total - paid);

  async function searchVendors(q: string) {
    const id = ++lookupId.current;
    if (q.trim().length < 2) { setSuggestions([]); return; }
    try {
      const res = await api.get(`/api/vendors?search=${encodeURIComponent(q.trim())}`);
      if (id !== lookupId.current) return;
      const list: VendorRow[] = res?.success?.data?.vendors || [];
      setSuggestions(list.slice(0, 6));
      const exact = list.find(v => v.phone === q.replace(/\D/g, ''));
      setMatch(exact || null);
      if (exact) set('vendor_name', exact.name);
    } catch { /* ignore lookup errors */ }
  }

  function onPhone(v: string) {
    const digits = v.replace(/\D/g, '').slice(0, 10);
    set('vendor_phone', digits);
    setMatch(null);
    setSuggestOpen(true);
    searchVendors(digits);
  }

  function pick(v: VendorRow) {
    setForm(f => ({ ...f, vendor_phone: v.phone, vendor_name: v.name }));
    setMatch(v);
    setSuggestOpen(false);
  }

  async function save() {
    if (form.vendor_phone.length !== 10) { showToast('Enter a 10-digit vendor mobile number', 'error'); return; }
    if (!form.vendor_name.trim()) { showToast('Enter vendor name', 'error'); return; }
    if (!form.item_name.trim()) { showToast('Enter what you purchased', 'error'); return; }
    if (qty < 1) { showToast('Quantity must be at least 1', 'error'); return; }
    if (paid > total) { showToast('Paid amount is more than total', 'error'); return; }
    setSaving(true);
    try {
      const res = await api.post('/api/vendors/purchases', {
        vendor_name: form.vendor_name.trim(),
        vendor_phone: form.vendor_phone,
        item_name: form.item_name.trim(),
        qty,
        total_cost: total,
        photo_urls: photos,
        date: form.date || today(),
        notes: form.notes.trim() || undefined,
        amount_paid: paid,
        payment_method: form.payment_method,
      });
      const vId = res?.success?.data?.vendor?.id;
      if (!vId) { showToast(res?.error?.message || 'Failed to save purchase', 'error'); return; }
      showToast(res.success.data.vendor_created ? `Purchase saved — new vendor ${form.vendor_name.trim()} created` : 'Purchase saved');
      onSaved(vId);
      onClose();
    } catch {
      showToast('Failed to save purchase', 'error');
    } finally {
      setSaving(false);
    }
  }

  const locked = !!vendor;

  return (
    <Modal open={open} onClose={onClose} title="New Purchase" maxWidth="max-w-2xl">
      <div className="space-y-5">
        {/* Vendor */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-bold text-[#20283b]">Vendor</p>
            {!locked && form.vendor_phone.length === 10 && (
              <span className={`text-xs font-semibold px-2 py-0.5 rounded-full tf-fade-in ${match ? 'text-[#16804a] bg-[#e6f5eb]' : 'text-[#3479e6] bg-[#e8f0fd]'}`}>
                {match ? 'Existing vendor' : 'New vendor — will be created'}
              </span>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="relative">
              <label className={labelCls}>Mobile No *</label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-[#798397] pointer-events-none">+91</span>
                <input
                  value={form.vendor_phone}
                  onChange={e => onPhone(e.target.value)}
                  onBlur={() => setTimeout(() => setSuggestOpen(false), 150)}
                  disabled={locked}
                  inputMode="numeric"
                  placeholder="10-digit number"
                  className={`${input} pl-11`}
                />
              </div>
              {!locked && suggestOpen && suggestions.length > 0 && (
                <ul className="absolute z-20 left-0 right-0 top-full mt-1 bg-white border border-[#e5e9f0] rounded-lg shadow-lg max-h-48 overflow-y-auto tf-drop-in">
                  {suggestions.map(v => (
                    <li key={v.id} onMouseDown={e => { e.preventDefault(); pick(v); }}
                      className="px-3 py-2 text-sm cursor-pointer border-b last:border-b-0 border-[#eef1f6] hover:bg-[#f5f7fb] transition-colors">
                      <p className="font-semibold text-[#20283b]">{v.name}</p>
                      <p className="text-xs text-[#798397] font-mono">{v.phone}{v.due > 0 ? ` · Due ${money(v.due)}` : ''}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <label className={labelCls}>Vendor Name *</label>
              <input
                value={form.vendor_name}
                onChange={e => set('vendor_name', e.target.value.slice(0, 100))}
                disabled={locked || !!match}
                placeholder="e.g. Shree Textiles"
                className={input}
              />
            </div>
          </div>
        </div>

        {/* Item */}
        <div>
          <p className="text-sm font-bold text-[#20283b] mb-2">Purchase</p>
          <div className="grid sm:grid-cols-[1fr_100px_140px] gap-3">
            <div>
              <label className={labelCls}>Item / Design *</label>
              <input value={form.item_name} onChange={e => set('item_name', e.target.value.slice(0, 150))} placeholder="e.g. Plazo pair" className={input} />
            </div>
            <div>
              <label className={labelCls}>Qty *</label>
              <input type="number" min="1" step="1" inputMode="numeric" value={form.qty} onChange={e => set('qty', e.target.value)} className={`${input} text-right tabular-nums`} />
            </div>
            <div>
              <label className={labelCls}>Total Cost (₹) *</label>
              <input type="number" min="0" step="0.01" inputMode="decimal" value={form.total_cost} onChange={e => set('total_cost', e.target.value)} placeholder="0" className={`${input} text-right tabular-nums`} />
            </div>
          </div>
          <div className="mt-3">
            <ImageUpload
              label="Design Photos"
              multiple
              folder="vendors"
              existingUrls={photos}
              onMultipleChange={urls => setPhotos(p => [...p, ...urls].slice(0, 10))}
              onRemoveExisting={url => setPhotos(p => p.filter(u => u !== url))}
            />
          </div>
        </div>

        {/* Payment */}
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className={labelCls}>Date</label>
            <DatePicker value={form.date} onChange={v => set('date', v)} clearable={false} max={today()} />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-[#798397] uppercase tracking-wide">Paid now (₹)</label>
              {paidTouched && (
                <button type="button" onClick={() => setPaidTouched(false)} className="text-[10px] font-semibold text-[#3479e6] hover:underline uppercase tracking-wide tf-fade-in">
                  Full amount
                </button>
              )}
            </div>
            <input type="number" min="0" step="0.01" value={paidStr}
              onFocus={e => e.target.select()}
              onChange={e => { setPaidTouched(true); set('amount_paid', e.target.value); }}
              className={`${input} text-right tabular-nums`} />
          </div>
          <div>
            <label className={labelCls}>Payment Method</label>
            <Select value={form.payment_method} onChange={v => set('payment_method', v)} options={PAY_METHODS.map(m => ({ value: m, label: m }))} searchable={false} />
          </div>
        </div>

        <div>
          <label className={labelCls}>Notes</label>
          <input value={form.notes} onChange={e => set('notes', e.target.value.slice(0, 1000))} placeholder="Optional" className={input} />
        </div>

        {/* Totals */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-[#f9fafb] border border-[#e5e9f0] py-2.5">
            <p className="text-[10px] font-bold text-[#798397] uppercase tracking-wide">Total</p>
            <p className="text-lg font-black text-[#20283b] tabular-nums">{money(total)}</p>
          </div>
          <div className="rounded-xl bg-[#eaf5ef] border border-[#237a59]/20 py-2.5">
            <p className="text-[10px] font-bold text-[#237a59] uppercase tracking-wide">Paid</p>
            <p className="text-lg font-black text-[#16804a] tabular-nums">{money(Math.min(paid, total))}</p>
          </div>
          <div className={`rounded-xl border py-2.5 transition-colors duration-200 ${due > 0 ? 'bg-[#fff0f1] border-[#f5c2c7]' : 'bg-[#f9fafb] border-[#e5e9f0]'}`}>
            <p className={`text-[10px] font-bold uppercase tracking-wide ${due > 0 ? 'text-[#b32642]' : 'text-[#798397]'}`}>Due</p>
            <p className={`text-lg font-black tabular-nums ${due > 0 ? 'text-[#b32642]' : 'text-[#16804a]'}`}>{money(due)}</p>
          </div>
        </div>

        <button
          onClick={save}
          disabled={saving}
          className="w-full py-3 bg-[#237a59] hover:bg-[#1d6649] text-white font-bold rounded-xl text-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
        >
          {saving ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Saving…</> : 'Save Purchase'}
        </button>
      </div>
    </Modal>
  );
}

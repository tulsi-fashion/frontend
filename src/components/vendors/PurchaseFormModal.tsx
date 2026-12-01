'use client';
import { useRef, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { Modal, Select, DatePicker, Button, Input, Field, FormSection, Badge } from '../ui';
import ImageUpload from '../ui/ImageUpload';
import { api } from '../../lib/api';
import { money, today, cn } from '../../lib/utils';
import { showToast } from '../ui/Toast';
import { PAY_METHODS, Vendor, VendorRow } from '../../types';

const EMPTY = {
  vendor_phone: '', vendor_name: '', item_name: '', qty: '1', total_cost: '', date: '',
  amount_paid: '', payment_method: 'Cash', notes: '',
};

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
    <Modal
      open={open}
      onClose={onClose}
      title="New purchase"
      description={locked ? `Record a purchase from ${vendor?.name}` : 'The vendor is matched by mobile number, or created on save'}
      icon={ShoppingBag}
      size="2xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} loading={saving}>{saving ? 'Saving…' : 'Save purchase'}</Button>
        </>
      }
    >
      <div className="space-y-6">
        {/* Vendor */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-sm font-semibold text-ink">Vendor</h3>
            {!locked && form.vendor_phone.length === 10 && (
              <span key={match ? 'existing' : 'new'} className="tf-fade-in">
                <Badge tone={match ? 'success' : 'primary'} dot>
                  {match ? 'Existing vendor' : 'New vendor — will be created'}
                </Badge>
              </span>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Mobile no." required className="relative">
              <Input
                value={form.vendor_phone}
                onChange={e => onPhone(e.target.value)}
                onBlur={() => setTimeout(() => setSuggestOpen(false), 150)}
                disabled={locked}
                inputMode="numeric"
                placeholder="10-digit number"
                prefix="+91"
                className="pl-11! tabular-nums"
              />
              {!locked && suggestOpen && suggestions.length > 0 && (
                <ul className="absolute z-20 left-0 right-0 top-full mt-1 bg-surface border border-line rounded-xl shadow-pop max-h-52 overflow-y-auto p-1 tf-drop-in">
                  {suggestions.map(v => (
                    <li
                      key={v.id}
                      onMouseDown={e => { e.preventDefault(); pick(v); }}
                      className="px-3 py-2 rounded-lg text-sm cursor-pointer hover:bg-soft transition-colors"
                    >
                      <p className="font-medium text-ink">{v.name}</p>
                      <p className="text-xs text-muted">
                        <span className="font-mono">{v.phone}</span>
                        {v.due > 0 && <span className="text-danger tabular-nums"> · Due {money(v.due)}</span>}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </Field>
            <Field label="Vendor name" required>
              <Input
                value={form.vendor_name}
                onChange={e => set('vendor_name', e.target.value.slice(0, 100))}
                disabled={locked || !!match}
                placeholder="e.g. Shree Textiles"
              />
            </Field>
          </div>
        </section>

        {/* Item */}
        <FormSection title="Purchase">
          <div className="grid grid-cols-2 sm:grid-cols-[1fr_100px_150px] gap-4">
            <Field label="Item / design" required className="col-span-2 sm:col-span-1">
              <Input value={form.item_name} onChange={e => set('item_name', e.target.value.slice(0, 150))} placeholder="e.g. Plazo pair" />
            </Field>
            <Field label="Qty" required>
              <Input type="number" min="1" step="1" inputMode="numeric" value={form.qty} onChange={e => set('qty', e.target.value)} className="text-right tabular-nums" />
            </Field>
            <Field label="Total cost" required>
              <Input
                type="number" min="0" step="0.01" inputMode="decimal" prefix="₹"
                value={form.total_cost} onChange={e => set('total_cost', e.target.value)} placeholder="0"
                className="text-right tabular-nums"
              />
            </Field>
          </div>
          <ImageUpload
            label="Design Photos"
            multiple
            folder="vendors"
            existingUrls={photos}
            onMultipleChange={urls => setPhotos(p => [...p, ...urls].slice(0, 10))}
            onRemoveExisting={url => setPhotos(p => p.filter(u => u !== url))}
          />
        </FormSection>

        {/* Payment */}
        <FormSection title="Payment">
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Date">
              <DatePicker value={form.date} onChange={v => set('date', v)} clearable={false} max={today()} />
            </Field>
            <Field
              label="Paid now"
              action={paidTouched && (
                <button type="button" onClick={() => setPaidTouched(false)} className="font-medium text-primary hover:underline tf-fade-in">
                  Full amount
                </button>
              )}
            >
              <Input
                type="number" min="0" step="0.01" inputMode="decimal" prefix="₹" value={paidStr}
                onFocus={e => e.target.select()}
                onChange={e => { setPaidTouched(true); set('amount_paid', e.target.value); }}
                className="text-right tabular-nums"
              />
            </Field>
            <Field label="Payment method">
              <Select value={form.payment_method} onChange={v => set('payment_method', v)} options={PAY_METHODS.map(m => ({ value: m, label: m }))} searchable={false} />
            </Field>
          </div>
          <Field label="Notes">
            <Input value={form.notes} onChange={e => set('notes', e.target.value.slice(0, 1000))} placeholder="Optional" />
          </Field>
        </FormSection>

        {/* Totals */}
        <div className="grid grid-cols-3 rounded-xl border border-line bg-soft divide-x divide-line overflow-hidden">
          <div className="px-3 py-3 text-center min-w-0">
            <p className="text-xs font-medium text-muted">Total</p>
            <p className="text-base sm:text-lg font-bold text-ink tabular-nums mt-0.5 truncate">{money(total)}</p>
          </div>
          <div className="px-3 py-3 text-center min-w-0">
            <p className="text-xs font-medium text-muted">Paid</p>
            <p className="text-base sm:text-lg font-bold text-success tabular-nums mt-0.5 truncate">{money(Math.min(paid, total))}</p>
          </div>
          <div className={cn('px-3 py-3 text-center min-w-0 transition-colors duration-200', due > 0 ? 'bg-danger-soft' : 'bg-success-soft')}>
            <p className={cn('text-xs font-medium transition-colors', due > 0 ? 'text-danger' : 'text-success')}>Due</p>
            <p className={cn('text-base sm:text-lg font-bold tabular-nums mt-0.5 truncate transition-colors', due > 0 ? 'text-danger' : 'text-success')}>{money(due)}</p>
          </div>
        </div>
      </div>
    </Modal>
  );
}

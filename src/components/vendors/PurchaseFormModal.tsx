'use client';
import { useEffect, useMemo, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { Modal, Select, DatePicker, Button, Input, Field, FormSection, Badge } from '../ui';
import ImageUpload from '../ui/ImageUpload';
import { api } from '../../lib/api';
import { money, today, cn } from '../../lib/utils';
import { showToast } from '../ui/Toast';
import { PAY_METHODS, Vendor } from '../../types';

const EMPTY = {
  vendor_id: '', item_name: '', qty: '1', total_cost: '', date: '',
  amount_paid: '', payment_method: 'Cash', notes: '',
};

type VendorOption = Pick<Vendor, 'id' | 'name' | 'phone' | 'vendor_code'>;

/**
 * Record a purchase from a vendor. The vendor is picked from a searchable list of all vendors
 * (add new vendors from the Vendors page). When `vendor` is given it is preselected and locked.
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
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [vendorsLoading, setVendorsLoading] = useState(false);

  // Reset the form each time the modal opens (state adjusted during render, not in an effect)
  const [wasOpen, setWasOpen] = useState(false);
  const [paidTouched, setPaidTouched] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm({ ...EMPTY, date: today(), vendor_id: vendor?.id || '' });
      setPhotos([]);
      setPaidTouched(false);
      if (!vendor) setVendorsLoading(true);
    }
  }

  // All vendors (no pagination) for the dropdown
  useEffect(() => {
    if (!open || vendor) return;
    let cancelled = false;
    api.get('/api/vendors/options')
      .then(res => { if (!cancelled) setVendors(Array.isArray(res?.success?.data?.vendors) ? res.success.data.vendors : []); })
      .catch(() => { if (!cancelled) showToast('Failed to load vendors', 'error'); })
      .finally(() => { if (!cancelled) setVendorsLoading(false); });
    return () => { cancelled = true; };
  }, [open, vendor]);

  const vendorOptions = useMemo(
    () => vendors.map(v => ({
      value: v.id,
      label: v.vendor_code ? `${v.vendor_code} · ${v.name}` : v.name,
      hint: v.phone,
    })),
    [vendors],
  );
  const picked = vendor || vendors.find(v => v.id === form.vendor_id) || null;

  const set = (k: keyof typeof EMPTY, v: string) => setForm(f => ({ ...f, [k]: v }));
  const qty = Math.max(0, Math.floor(Number(form.qty) || 0));
  // Cost entered is the total for the whole purchase — not multiplied by qty
  const total = Math.round(Math.max(0, Number(form.total_cost) || 0) * 100) / 100;
  // Paid now defaults to the full total until the user edits it
  const paidStr = paidTouched ? form.amount_paid : (total ? String(total) : '');
  const paid = Math.max(0, Number(paidStr) || 0);
  const due = Math.max(0, total - paid);

  async function save() {
    if (!form.vendor_id) { showToast('Select a vendor', 'error'); return; }
    if (!form.item_name.trim()) { showToast('Enter what you purchased', 'error'); return; }
    if (qty < 1) { showToast('Quantity must be at least 1', 'error'); return; }
    if (paid > total) { showToast('Paid amount is more than total', 'error'); return; }
    setSaving(true);
    try {
      const res = await api.post('/api/vendors/purchases', {
        vendor_id: form.vendor_id,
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
      showToast('Purchase saved');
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
      description={locked ? `Record a purchase from ${vendor?.name}` : 'Pick the vendor, then enter what you bought'}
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
          <h3 className="text-sm font-semibold text-ink">Vendor</h3>
          <div className="grid sm:grid-cols-[minmax(0,1fr)_auto] gap-4 items-end">
            <Field label="Vendor" required>
              {locked ? (
                <Select
                  value={vendor!.id}
                  onChange={() => {}}
                  options={[{ value: vendor!.id, label: vendor!.vendor_code ? `${vendor!.vendor_code} · ${vendor!.name}` : vendor!.name, hint: vendor!.phone }]}
                  disabled
                />
              ) : (
                <Select
                  value={form.vendor_id}
                  onChange={v => set('vendor_id', v)}
                  options={vendorOptions}
                  placeholder={vendorsLoading ? 'Loading vendors…' : vendors.length ? 'Select vendor' : 'No vendors yet — add one on the Vendors page'}
                  searchPlaceholder="Search name, code or mobile…"
                  disabled={vendorsLoading || vendors.length === 0}
                />
              )}
            </Field>
            {picked && (
              <div key={picked.id} className="flex items-center gap-2 pb-2.5 text-[13px] text-muted tf-fade-in">
                {picked.vendor_code && <Badge tone="primary">{picked.vendor_code}</Badge>}
                <span className="font-mono tabular-nums">+91 {picked.phone}</span>
              </div>
            )}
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

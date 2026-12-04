'use client';
import { useState } from 'react';
import { Lock, Pencil, Truck } from 'lucide-react';
import { Modal, Button, Input, Field } from '../ui';
import { api } from '../../lib/api';
import { showToast } from '../ui/Toast';
import { Vendor } from '../../types';

const EMPTY = { name: '', phone: '', vendor_code: '' };

/**
 * Add a vendor (name, mobile no., vendor code — blank code → next V001, V002…),
 * or edit one when `vendor` is given. The vendor code is set only when adding; it can't be changed later.
 */
export default function VendorFormModal({ open, onClose, onSaved, vendor }: {
  open: boolean;
  onClose: () => void;
  onSaved: (vendor: Vendor) => void;
  vendor?: Vendor | null;
}) {
  const editing = !!vendor;
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);

  // Reset each time the modal opens (state adjusted during render, not in an effect)
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setForm(vendor ? { name: vendor.name, phone: vendor.phone, vendor_code: vendor.vendor_code || '' } : EMPTY);
  }

  async function save() {
    if (!form.name.trim()) { showToast('Enter vendor name', 'error'); return; }
    if (!/^\d{10}$/.test(form.phone)) { showToast('Mobile must be 10 digits', 'error'); return; }
    setSaving(true);
    try {
      const res = editing
        ? await api.put(`/api/vendors/${vendor!.id}`, { name: form.name.trim(), phone: form.phone })
        : await api.post('/api/vendors', {
            name: form.name.trim(),
            phone: form.phone,
            ...(form.vendor_code.trim() && { vendor_code: form.vendor_code.trim() }),
          });
      const saved: Vendor | undefined = res?.success?.data?.vendor;
      if (!saved) { showToast(res?.error?.message || `Failed to ${editing ? 'update' : 'add'} vendor`, 'error'); return; }
      showToast(editing ? 'Vendor updated' : `Vendor ${saved.vendor_code} · ${saved.name} added`);
      onSaved(saved);
      onClose();
    } catch {
      showToast(`Failed to ${editing ? 'update' : 'add'} vendor`, 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit vendor' : 'Add vendor'}
      description={editing ? `Update details for ${vendor!.vendor_code || vendor!.name}` : 'Vendors added here can be picked when recording a purchase'}
      icon={editing ? Pencil : Truck}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={save} loading={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : 'Add vendor'}</Button>
        </>
      }
    >
      <form className="space-y-4" onSubmit={e => { e.preventDefault(); save(); }}>
        <Field
          label="Vendor code"
          required={editing}
          hint={editing ? 'Set when the vendor was added — it can’t be changed' : 'Leave blank to auto-assign (V001, V002…). Can’t be changed later.'}
        >
          {editing ? (
            <div className="flex items-center gap-2 h-10 px-3 rounded-lg border border-line bg-soft text-sm font-mono font-semibold text-ink-2">
              <Lock className="w-3.5 h-3.5 text-faint" />
              {form.vendor_code || '—'}
            </div>
          ) : (
            <Input
              value={form.vendor_code}
              onChange={e => setForm(f => ({ ...f, vendor_code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30) }))}
              className="font-mono uppercase"
              placeholder="Auto"
            />
          )}
        </Field>
        <Field label="Vendor name" required>
          <Input
            autoFocus
            value={form.name}
            onChange={e => setForm(f => ({ ...f, name: e.target.value.slice(0, 100) }))}
            placeholder="e.g. Shree Textiles"
          />
        </Field>
        <Field label="Mobile no." required>
          <Input
            value={form.phone}
            inputMode="numeric"
            prefix="+91"
            placeholder="10-digit number"
            className="pl-11! tabular-nums"
            onChange={e => setForm(f => ({ ...f, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))}
          />
        </Field>
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}

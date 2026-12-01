'use client';
import { useEffect, useRef, useState } from 'react';
import { Minus, PackagePlus, Plus } from 'lucide-react';
import Modal from './ui/Modal';
import Button, { IconButton } from './ui/Button';
import Input from './ui/Input';
import Field from './ui/Field';
import { api } from '../lib/api';
import { cn, money } from '../lib/utils';
import { showToast } from './ui/Toast';
import { BillableProduct } from '../store/cartStore';

/**
 * Restock a single variant from the billing screen.
 * Product details are read-only; only the quantity to add is editable.
 * Uses the add-stock endpoint so a purchase entry is recorded (cost = current purchase price).
 */
export default function QuickStockModal({ product, onClose, onUpdated }: {
  product: BillableProduct | null;
  onClose: () => void;
  onUpdated: (variantId: string, newStock: number) => void;
}) {
  const [qty, setQty] = useState('1');
  const [saving, setSaving] = useState(false);
  // Keep showing the last product while the close animation plays
  const [shown, setShown] = useState<BillableProduct | null>(product);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (product) {
      setShown(product);
      setQty('1');
      setTimeout(() => inputRef.current?.select(), 80);
    }
  }, [product]);

  const p = shown;
  const addQty = Math.floor(Number(qty) || 0);

  async function handleSave() {
    if (!p) return;
    if (addQty < 1) { showToast('Enter a quantity of at least 1', 'error'); return; }
    setSaving(true);
    try {
      const res = await api.put(`/api/products/variant/${p.id}/stock`, {
        qty: addQty,
        unit_cost: Number(p.purchase_price) || 0,
        notes: 'Restocked from billing',
      });
      const newStock = res?.success?.data?.new_stock;
      if (typeof newStock !== 'number') {
        showToast(res?.error?.message || 'Failed to update stock', 'error');
        return;
      }
      showToast(`Stock updated — ${p.name} (${p.size}) now ${newStock}`);
      onUpdated(p.id, newStock);
      onClose();
    } catch (err: any) {
      showToast(err?.message || 'Failed to update stock', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={!!product}
      onClose={onClose}
      title="Update stock"
      description="Add received units to this size"
      icon={PackagePlus}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button icon={PackagePlus} onClick={handleSave} loading={saving} disabled={addQty < 1}>
            {saving ? 'Updating…' : 'Update stock'}
          </Button>
        </>
      }
    >
      {p && (
        <div className="space-y-5">
          <div className="flex gap-3 p-3 rounded-xl bg-soft border border-line-soft">
            {p.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.photo_url} alt="" className="w-16 h-16 rounded-lg object-cover border border-line shrink-0" />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-surface border border-line flex items-center justify-center shrink-0">
                <PackagePlus className="w-6 h-6 text-faint" />
              </div>
            )}
            <div className="min-w-0 text-sm">
              <p className="font-semibold text-ink truncate">{p.name}</p>
              <p className="text-xs text-muted font-mono mt-0.5 truncate">{p.sku} · {p.barcode}</p>
              <p className="text-xs text-muted mt-1">
                Size <span className="font-semibold text-ink">{p.size}</span> · <span className="tabular-nums">{money(p.selling_price)}</span>
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-xl border border-line py-2.5">
              <p className="text-xs font-medium text-muted">Current</p>
              <p className={cn('text-lg font-bold tabular-nums mt-0.5', p.stock <= 0 ? 'text-danger' : 'text-ink')}>{p.stock}</p>
            </div>
            <div className="rounded-xl border border-line py-2.5">
              <p className="text-xs font-medium text-muted">Adding</p>
              <p key={addQty} className="text-lg font-bold tabular-nums text-ink mt-0.5 tf-fade-in">+{Math.max(0, addQty)}</p>
            </div>
            <div className="rounded-xl border border-primary-line bg-primary-soft py-2.5">
              <p className="text-xs font-medium text-primary">New stock</p>
              <p key={addQty} className="text-lg font-bold tabular-nums text-primary mt-0.5 tf-fade-in">{p.stock + Math.max(0, addQty)}</p>
            </div>
          </div>

          <Field label="Quantity to add">
            <div className="flex items-center gap-2">
              <IconButton
                icon={Minus}
                label="Decrease"
                variant="secondary"
                className="w-10 h-10"
                onClick={() => setQty(String(Math.max(1, addQty - 1)))}
              />
              <Input
                ref={inputRef}
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={qty}
                onChange={e => setQty(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSave(); } }}
                className="flex-1 text-center text-base font-semibold tabular-nums"
              />
              <IconButton
                icon={Plus}
                label="Increase"
                variant="secondary"
                className="w-10 h-10"
                onClick={() => setQty(String(addQty + 1))}
              />
            </div>
          </Field>
        </div>
      )}
    </Modal>
  );
}

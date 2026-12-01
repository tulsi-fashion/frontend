'use client';
import { useEffect, useRef, useState } from 'react';
import { PackagePlus } from 'lucide-react';
import Modal from './ui/Modal';
import { api } from '../lib/api';
import { money } from '../lib/utils';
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
    <Modal open={!!product} onClose={onClose} title="Update Stock" maxWidth="max-w-md">
      {p && (
        <div className="space-y-4">
          <div className="flex gap-3 p-3 rounded-xl bg-[#f9fafb] border border-[#e5e9f0]">
            {p.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={p.photo_url} alt="" className="w-16 h-16 rounded-lg object-cover border border-[#e5e9f0] shrink-0" />
            ) : (
              <div className="w-16 h-16 rounded-lg bg-white border border-[#e5e9f0] flex items-center justify-center shrink-0">
                <PackagePlus className="w-6 h-6 text-[#c3cad6]" />
              </div>
            )}
            <div className="min-w-0 text-sm">
              <p className="font-bold text-[#20283b] truncate">{p.name}</p>
              <p className="text-xs text-[#798397] font-mono mt-0.5">{p.sku} · {p.barcode}</p>
              <p className="text-xs text-[#798397] mt-0.5">Size <span className="font-semibold text-[#20283b]">{p.size}</span> · {money(p.selling_price)}</p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg border border-[#e5e9f0] py-2">
              <p className="text-[10px] font-bold text-[#798397] uppercase tracking-wide">Current</p>
              <p className={`text-lg font-black tabular-nums ${p.stock <= 0 ? 'text-[#b32642]' : 'text-[#20283b]'}`}>{p.stock}</p>
            </div>
            <div className="rounded-lg border border-[#e5e9f0] py-2">
              <p className="text-[10px] font-bold text-[#798397] uppercase tracking-wide">Adding</p>
              <p className="text-lg font-black tabular-nums text-[#3479e6]">+{Math.max(0, addQty)}</p>
            </div>
            <div className="rounded-lg border border-[#237a59]/30 bg-[#eaf5ef] py-2">
              <p className="text-[10px] font-bold text-[#237a59] uppercase tracking-wide">New Stock</p>
              <p className="text-lg font-black tabular-nums text-[#237a59] transition-all">{p.stock + Math.max(0, addQty)}</p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#798397] uppercase tracking-wide mb-1.5">Quantity to add</label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setQty(String(Math.max(1, addQty - 1)))}
                className="w-10 h-10 rounded-lg border border-[#e5e9f0] bg-white hover:bg-[#f5f7fb] font-bold text-[#20283b] transition-colors active:scale-95"
              >−</button>
              <input
                ref={inputRef}
                type="number"
                inputMode="numeric"
                min="1"
                step="1"
                value={qty}
                onChange={e => setQty(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleSave(); } }}
                className="flex-1 px-3 py-2.5 rounded-lg border border-[#e5e9f0] text-center text-base font-bold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59]"
              />
              <button
                type="button"
                onClick={() => setQty(String(addQty + 1))}
                className="w-10 h-10 rounded-lg border border-[#e5e9f0] bg-white hover:bg-[#f5f7fb] font-bold text-[#20283b] transition-colors active:scale-95"
              >+</button>
            </div>
          </div>

          <button
            onClick={handleSave}
            disabled={saving || addQty < 1}
            className="w-full py-3 bg-[#237a59] hover:bg-[#1d6649] text-white font-bold rounded-xl text-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {saving
              ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Updating…</>
              : <><PackagePlus className="w-4 h-4" /> Update Stock</>}
          </button>
        </div>
      )}
    </Modal>
  );
}

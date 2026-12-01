'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Search, Trash2, ShoppingCart, Undo2, AlertTriangle, PencilLine, RefreshCw, ArrowRight } from 'lucide-react';
import { api } from '../../../../../lib/api';
import { money, formatDate } from '../../../../../lib/utils';
import { Product, Sale, StitchingSuggestion, MEASUREMENT_FIELDS, MeasurementKey } from '../../../../../types';
import Modal from '../../../../../components/ui/Modal';
import Select from '../../../../../components/ui/Select';
import TopBar from '../../../../../components/layout/TopBar';
import { showToast } from '../../../../../components/ui/Toast';
import StitchingPanel, { StitchingSwitch, defaultStitchLabel } from '../../../../../components/StitchingPanel';
import {
  useEditCartStore, BillableProduct, CartItem, PieceMeasurement,
  emptyPiece, resolvePieces, pieceHasValue, itemStitchTotal,
} from '../../../../../store/cartStore';

const PAY_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer'];

/** One bill line as returned by GET /api/sales/:id/edit-data */
interface EditLine {
  sale_item_id: string;
  variant_id: string | null;
  product_id: string;
  sku: string;
  barcode: string;
  name: string;
  size: string;
  qty: number;
  price: number;
  cost: number;
  stitching: boolean;
  available_stock: number;
  product_available: boolean;
  photo_url?: string | null;
  measurements: Array<Partial<Record<MeasurementKey, number | null>> & { label?: string; notes?: string | null; price?: number }>;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function lineToCartItem(l: EditLine): CartItem {
  const pieces: PieceMeasurement[] = l.measurements.map(m => ({
    label: m.label || '',
    label_touched: true,
    values: Object.fromEntries(
      MEASUREMENT_FIELDS.map(f => [f.key, m[f.key] != null ? String(m[f.key]) : ''])
    ) as Record<MeasurementKey, string>,
    notes: m.notes || '',
    price: String(m.price ?? 0),
    same_as_first: false,
  }));
  while (pieces.length < Math.max(1, l.qty)) pieces.push(emptyPiece(pieces.length));
  return {
    product_id: l.product_id,
    // Lines whose product was deleted have no variant — key them by the bill line instead
    variant_id: l.variant_id || `line:${l.sale_item_id}`,
    sku: l.sku,
    barcode: l.barcode,
    name: l.name,
    size: l.size,
    qty: l.qty,
    price: l.price,
    cost: l.cost,
    photo_url: l.photo_url || undefined,
    // Shelf stock + what this bill already holds; deleted products can only go down
    max_stock: l.product_available ? l.available_stock + l.qty : l.qty,
    stitching: l.stitching,
    measurements: pieces,
    sale_item_id: l.sale_item_id,
    original_qty: l.qty,
  };
}

/** Stitched pieces are numbered across the whole bill (1, 2, 3…) for default labels */
function stitchStartNumbers(items: CartItem[]) {
  const start: Record<string, number> = {};
  items.reduce((n, i) => { start[i.variant_id] = n; return i.stitching ? n + i.qty : n; }, 1);
  return start;
}

function buildItemsPayload(items: CartItem[], customerName: string) {
  const start = stitchStartNumbers(items);
  return items.map(i => ({
    ...(i.sale_item_id ? { sale_item_id: i.sale_item_id } : { variant_id: i.variant_id }),
    qty: i.qty,
    stitching: i.stitching,
    ...(i.stitching && {
      measurements: resolvePieces(i).slice(0, i.qty).map((p, idx) => ({
        label: (p.label_touched && p.label.trim()) || defaultStitchLabel(customerName, start[i.variant_id] + idx),
        notes: p.notes.trim() || undefined,
        price: Math.max(0, Number(p.price) || 0),
        ...Object.fromEntries(
          MEASUREMENT_FIELDS.filter(f => Number(p.values[f.key]) > 0).map(f => [f.key, Number(p.values[f.key])])
        ),
      })),
    }),
  }));
}

function signature(items: CartItem[], customerName: string, discount: number) {
  return JSON.stringify({ items: buildItemsPayload(items, customerName), discount: round2(discount) });
}

interface LineChange { key: string; name: string; size: string; from: number; to: number; price: number; kind: 'added' | 'removed' | 'qty' | 'stitching'; }

export default function EditBillPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { items, addItem, removeItem, updateQty, setItems, subtotal, stitchingTotal } = useEditCartStore();

  const [loading, setLoading] = useState(true);
  const [sale, setSale] = useState<Sale | null>(null);
  const [originals, setOriginals] = useState<CartItem[]>([]);
  const [originalSig, setOriginalSig] = useState('');
  const [unavailable, setUnavailable] = useState<Set<string>>(new Set());
  const [conflict, setConflict] = useState(false);

  const [discount, setDiscount] = useState('0');
  const [collect, setCollect] = useState('0');
  const [collectMethod, setCollectMethod] = useState('Cash');
  const [refundMethod, setRefundMethod] = useState('Cash');
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [savedMeasurements, setSavedMeasurements] = useState<StitchingSuggestion[]>([]);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const searchIdRef = useRef(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<BillableProduct[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // ── Load the bill into the (separate) edit cart ──
  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setConflict(false);
    try {
      const res = await api.get(`/api/sales/${id}/edit-data`);
      const s: Sale | undefined = res?.success?.data?.sale;
      const lines: EditLine[] = res?.success?.data?.lines || [];
      if (!s?.id) {
        showToast(res?.error?.message || 'Bill not found', 'error');
        router.replace('/bills');
        return;
      }
      const cart = lines.map(lineToCartItem);
      setSale(s);
      setItems(cart);
      setOriginals(cart);
      setUnavailable(new Set(lines.filter(l => !l.product_available).map(l => l.sale_item_id)));
      setDiscount(String(Number(s.discount) || 0));
      setCollect('0');
      setReason('');
      setOriginalSig(signature(cart, s.customer_name || '', Number(s.discount) || 0));

      const phone = (s.customer_phone || '').replace(/\D/g, '');
      if (phone.length === 10) {
        api.get(`/api/stitchings/suggestions?phone=${encodeURIComponent(phone)}`)
          .then(r => setSavedMeasurements(Array.isArray(r?.success?.data?.suggestions) ? r.success.data.suggestions : []))
          .catch(() => setSavedMeasurements([]));
      }
    } catch {
      showToast('Failed to load bill', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, router, setItems]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);
  // Leave nothing behind in the edit cart
  useEffect(() => () => useEditCartStore.getState().clearCart(), []);

  // ── Product search ──
  const handleSearch = useCallback(async (q: string) => {
    if (!q.trim()) { setSearchResults([]); return; }
    setSearchLoading(true);
    const reqId = ++searchIdRef.current;
    try {
      const data = await api.get(`/api/products?search=${encodeURIComponent(q)}`);
      if (reqId !== searchIdRef.current) return;
      const products: Product[] = Array.isArray(data?.success?.data?.products) ? data.success.data.products : [];
      const flat: BillableProduct[] = [];
      for (const p of products) {
        for (const v of p.variants || []) {
          flat.push({
            id: v.id, product_id: p.id, sku: p.sku, barcode: v.barcode, name: p.name,
            size: v.size_info?.name || '—',
            purchase_price: Number(v.purchase_price ?? p.purchase_price),
            selling_price: Number(v.selling_price ?? p.selling_price),
            stock: v.stock, photo_url: p.photo_url,
          });
        }
      }
      setSearchResults(flat.slice(0, 10));
    } catch {
      if (reqId === searchIdRef.current) setSearchResults([]);
    } finally {
      if (reqId === searchIdRef.current) setSearchLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) return; // cleared in the input's onChange
    const t = setTimeout(() => handleSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery, handleSearch]);

  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (!searchBoxRef.current || searchBoxRef.current.contains(e.target as Node)) return;
      if (!searchQuery && searchResults.length === 0) return;
      setSearchQuery('');
      setSearchResults([]);
    }
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [searchQuery, searchResults.length]);

  function handleAdd(p: BillableProduct) {
    const existing = items.find(i => i.variant_id === p.id);
    if (existing?.sale_item_id) {
      // Merging into a line already on the bill: its room is shelf stock + what the bill holds
      if (existing.qty >= existing.max_stock) { showToast(`No more stock for ${p.name}`, 'error'); return; }
    }
    addItem(p);
    showToast(`Added: ${p.name}`);
  }

  // ── Derived money ──
  const customerName = sale?.customer_name || '';
  const sub = subtotal();
  const stitchSum = stitchingTotal();
  const disc = Math.min(Math.max(Number(discount) || 0, 0), sub);
  const total = round2(sub - disc);
  const oldTotal = Number(sale?.total || 0);
  const paid = Number(sale?.amount_paid || 0);
  const oldDue = Number(sale?.amount_due || 0);
  const refund = round2(Math.max(0, paid - total));
  const balance = round2(Math.max(0, total - paid));
  const collectNum = round2(Math.max(0, Number(collect) || 0));
  const collectTooMuch = collectNum > balance;
  const dueAfter = round2(Math.max(0, balance - collectNum));
  const diff = round2(total - oldTotal);

  const stitchStartNo = stitchStartNumbers(items);
  const dirty = !!sale && signature(items, customerName, disc) !== originalSig;
  const removed = originals.filter(o => !items.some(i => i.sale_item_id === o.sale_item_id));

  // Warn before leaving with unsaved changes
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  function undoRemove(o: CartItem) {
    if (items.some(i => i.variant_id === o.variant_id)) {
      showToast(`Remove the newly added ${o.name} first`, 'error');
      return;
    }
    setItems([...items, o]);
  }

  function resetAll() {
    setItems(originals);
    setDiscount(String(Number(sale?.discount) || 0));
    setCollect('0');
  }

  function lineChanges(): LineChange[] {
    const out: LineChange[] = [];
    for (const o of originals) {
      const cur = items.find(i => i.sale_item_id === o.sale_item_id);
      if (!cur) out.push({ key: o.variant_id, name: o.name, size: o.size, from: o.qty, to: 0, price: o.price, kind: 'removed' });
      else if (cur.qty !== o.qty) out.push({ key: o.variant_id, name: o.name, size: o.size, from: o.qty, to: cur.qty, price: o.price, kind: 'qty' });
      else if (cur.stitching !== o.stitching) out.push({ key: o.variant_id, name: o.name, size: o.size, from: o.qty, to: cur.qty, price: o.price, kind: 'stitching' });
    }
    for (const i of items.filter(x => !x.sale_item_id)) {
      out.push({ key: i.variant_id, name: i.name, size: i.size, from: 0, to: i.qty, price: i.price, kind: 'added' });
    }
    return out;
  }

  function handleReview() {
    if (items.length === 0) { showToast('A bill needs at least one item', 'error'); return; }
    for (const it of items) {
      if (!it.stitching) continue;
      const missing = resolvePieces(it).slice(0, it.qty).findIndex(p => !pieceHasValue(p));
      if (missing >= 0) {
        showToast(`Enter stitching measurements for ${it.name}${it.qty > 1 ? ` (piece ${missing + 1})` : ''}`, 'error');
        return;
      }
    }
    if (collectTooMuch) { showToast(`You can collect at most ${money(balance)}`, 'error'); return; }
    setConfirmOpen(true);
  }

  async function handleSave() {
    if (!sale) return;
    setSubmitting(true);
    try {
      const res = await api.put(`/api/sales/${sale.id}`, {
        expected_updated_at: sale.updated_at,
        items: buildItemsPayload(items, customerName),
        discount: disc,
        ...(collectNum > 0 && { collect_amount: collectNum, collect_method: collectMethod }),
        ...(refund > 0 && { refund_method: refundMethod }),
        ...(reason.trim() && { reason: reason.trim() }),
      });
      if (!res?.success) {
        setConfirmOpen(false);
        if (res?.error?.statusCode === 409) setConflict(true);
        showToast(res?.error?.message || 'Failed to update bill', 'error');
        return;
      }
      const refunded = Number(res.success.data?.refunded || 0);
      showToast(refunded > 0 ? `Bill updated — return ${money(refunded)} to the customer` : 'Bill updated');
      setOriginalSig(signature(items, customerName, disc)); // so the leave-page guard doesn't fire
      setConfirmOpen(false);
      router.push(`/bills/${sale.id}`);
    } catch {
      showToast('Failed to update bill', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  if (loading || !sale) {
    return (
      <div>
        <TopBar title="Edit Bill" />
        <div className="p-6 grid lg:grid-cols-[1fr_380px] gap-6">
          <div className="space-y-4">
            <div className="h-24 bg-[#f5f7fb] rounded-xl animate-pulse" />
            <div className="h-80 bg-[#f5f7fb] rounded-xl animate-pulse" />
          </div>
          <div className="h-96 bg-[#f5f7fb] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  const changes = confirmOpen ? lineChanges() : [];

  return (
    <div>
      <TopBar title={`Edit ${sale.invoice_no}`} />

      {/* Confirm */}
      <Modal open={confirmOpen} onClose={() => !submitting && setConfirmOpen(false)} title="Confirm bill changes" maxWidth="max-w-lg">
        <div className="space-y-4 text-sm">
          {changes.length > 0 && (
            <div>
              <p className="text-[11px] font-bold text-[#798397] uppercase tracking-wider mb-2">Items</p>
              <ul className="space-y-1.5">
                {changes.map(c => (
                  <li key={c.key} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-[#f9fafb] border border-[#eef1f6]">
                    <span className="min-w-0">
                      <span className="font-semibold text-[#20283b]">{c.name}</span>
                      <span className="text-[#798397]"> · {c.size}</span>
                    </span>
                    <span className={`shrink-0 text-xs font-bold ${c.kind === 'added' ? 'text-[#16804a]' : c.kind === 'removed' ? 'text-[#b32642]' : 'text-[#9a5f10]'}`}>
                      {c.kind === 'added' && `+ Added ×${c.to}`}
                      {c.kind === 'removed' && `Removed ×${c.from} (back to stock)`}
                      {c.kind === 'qty' && `Qty ${c.from} → ${c.to}`}
                      {c.kind === 'stitching' && 'Stitching changed'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="bg-[#f9fafb] rounded-xl p-4 space-y-2 border border-[#eef1f6]">
            <div className="flex justify-between"><span className="text-[#798397]">Bill total</span>
              <span className="font-semibold tabular-nums">{money(oldTotal)} <ArrowRight className="inline w-3 h-3 text-[#98a2b6]" /> <span className="font-bold text-[#20283b]">{money(total)}</span></span>
            </div>
            <div className="flex justify-between"><span className="text-[#798397]">Already paid</span><span className="font-semibold tabular-nums text-[#16804a]">{money(paid)}</span></div>
            {refund > 0 && (
              <div className="flex justify-between px-3 py-2 -mx-1 rounded-lg bg-[#fff6e8] border border-[#f3d9ae]">
                <span className="font-bold text-[#9a5f10]">Return to customer ({refundMethod})</span>
                <span className="font-black tabular-nums text-[#9a5f10]">{money(refund)}</span>
              </div>
            )}
            {collectNum > 0 && (
              <div className="flex justify-between"><span className="text-[#798397]">Collect now ({collectMethod})</span><span className="font-bold tabular-nums text-[#16804a]">{money(collectNum)}</span></div>
            )}
            <div className="flex justify-between pt-2 border-t border-[#e5e9f0]">
              <span className="font-bold text-[#20283b]">Due after save</span>
              <span className={`font-black tabular-nums ${dueAfter > 0 ? 'text-[#b32642]' : 'text-[#16804a]'}`}>{money(dueAfter)}</span>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setConfirmOpen(false)}
              disabled={submitting}
              className="flex-1 py-2.5 border border-[#e5e9f0] hover:bg-[#f5f7fb] text-[#20283b] font-semibold rounded-lg transition-colors disabled:opacity-50"
            >
              Back
            </button>
            <button
              onClick={handleSave}
              disabled={submitting}
              className="flex-1 py-2.5 bg-[#237a59] hover:bg-[#1d6649] text-white font-bold rounded-lg transition-colors disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {submitting ? <><span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Saving…</> : 'Save Changes'}
            </button>
          </div>
        </div>
      </Modal>

      <div className="p-6 grid lg:grid-cols-[1fr_380px] gap-6">
        {/* LEFT */}
        <div className="space-y-4 min-w-0">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <Link href={`/bills/${sale.id}`} className="flex items-center gap-1.5 text-sm font-semibold text-[#798397] hover:text-[#20283b] transition-colors">
              <ArrowLeft className="w-4 h-4" /> Back to bill
            </Link>
            <div className={`transition-all duration-200 ${dirty ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1 pointer-events-none'}`}>
              <button onClick={resetAll} className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#3479e6] hover:underline">
                <Undo2 className="w-3.5 h-3.5" /> Reset all changes
              </button>
            </div>
          </div>

          {/* Conflict banner */}
          <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${conflict ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
            <div className="overflow-hidden min-h-0">
              <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#fff6e8] border border-[#f3d9ae]">
                <p className="text-sm text-[#9a5f10] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> This bill changed after you opened it. Reload to get the latest version.
                </p>
                <button onClick={load} className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#c27a1a] hover:bg-[#9a5f10] text-white text-xs font-semibold rounded-lg transition-colors">
                  <RefreshCw className="w-3.5 h-3.5" /> Reload
                </button>
              </div>
            </div>
          </div>

          {/* Bill info (customer is fixed on an issued bill) */}
          <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-4 flex items-center justify-between gap-4 flex-wrap">
            <div>
              <p className="text-[11px] font-bold text-[#798397] uppercase tracking-wider">Customer</p>
              <p className="text-sm font-bold text-[#20283b]">{sale.customer_name || 'Walk-in'}</p>
              <p className="text-xs text-[#798397]">{sale.customer_phone ? `+91 ${sale.customer_phone}` : '—'}</p>
            </div>
            <div className="text-right">
              <p className="font-mono text-xs font-bold text-[#3479e6]">{sale.invoice_no}</p>
              <p className="text-xs text-[#798397]">{formatDate(sale.date)}{sale.time ? ` · ${sale.time.slice(0, 5)}` : ''}</p>
              {Number(sale.edit_count) > 0 && (
                <span className="inline-block mt-1 text-[10px] font-bold text-[#9a5f10] bg-[#fff6e8] px-2 py-0.5 rounded-full">
                  Edited {sale.edit_count} time{Number(sale.edit_count) > 1 ? 's' : ''}
                </span>
              )}
            </div>
          </div>

          {/* Product search */}
          <div ref={searchBoxRef} className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-4">
            <h3 className="text-sm font-bold text-[#20283b] mb-3">Add Products</h3>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#798397]" />
              <input
                value={searchQuery}
                onChange={e => {
                  setSearchQuery(e.target.value);
                  if (!e.target.value.trim()) { searchIdRef.current++; setSearchResults([]); setSearchLoading(false); }
                }}
                placeholder="Search by name, SKU, barcode… (or scan)"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#e5e9f0] text-sm focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59]"
              />
            </div>
            {searchLoading && <p className="text-xs text-[#798397] mt-2">Searching…</p>}
            {searchResults.length > 0 && (
              <div className="mt-2 space-y-1.5 max-h-56 overflow-y-auto tf-fade-in">
                {searchResults.map(p => (
                  <div key={p.id} className="flex items-center justify-between p-2.5 rounded-lg bg-[#f9fafb] border border-[#e5e9f0] hover:border-[#237a59]/30 transition-colors">
                    <div>
                      <p className="text-sm font-semibold text-[#20283b]">{p.name} <span className="text-[#798397] font-normal">· Size {p.size}</span></p>
                      <p className="text-xs text-[#798397] font-mono">{p.sku} · {money(p.selling_price)}</p>
                      {p.stock <= 0
                        ? <p className="text-xs text-[#b32642] font-semibold">OUT OF STOCK</p>
                        : <p className="text-xs text-[#798397]">In stock: <span className="font-semibold text-[#20283b]">{p.stock}</span></p>}
                    </div>
                    <button
                      onClick={() => handleAdd(p)}
                      disabled={p.stock <= 0}
                      className="shrink-0 px-3 py-1.5 bg-[#237a59] hover:bg-[#1d6649] text-white text-xs font-semibold rounded-lg transition-all duration-150 active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      Add
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Items */}
          <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-4">
            <h3 className="text-sm font-bold text-[#20283b] mb-3">Items ({items.length})</h3>
            {items.length === 0 ? (
              <div className="py-10 text-center text-[#798397] tf-fade-in">
                <ShoppingCart className="w-10 h-10 mx-auto mb-3 opacity-20" />
                <p className="text-sm">A bill needs at least one item. Add a product or undo a removal below.</p>
              </div>
            ) : (
              <div className="space-y-2">
                {items.map(item => {
                  const isNew = !item.sale_item_id;
                  const qtyChanged = !isNew && item.original_qty !== item.qty;
                  const gone = !!item.sale_item_id && unavailable.has(item.sale_item_id);
                  return (
                    <div key={item.variant_id} className={`p-3 rounded-xl border transition-colors duration-300 tf-fade-in ${item.stitching ? 'bg-[#faf7ff] border-[#e4dcf7]' : isNew ? 'bg-[#f3faf6] border-[#cfe9db]' : 'bg-[#f9fafb] border-[#e5e9f0]'}`}>
                      <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-semibold text-[#20283b] truncate flex items-center gap-1.5">
                            {item.name}
                            {isNew && <span className="text-[10px] font-bold text-[#16804a] bg-[#e6f5eb] px-1.5 py-0.5 rounded-full">NEW</span>}
                            {qtyChanged && <span className="text-[10px] font-bold text-[#9a5f10] bg-[#fff6e8] px-1.5 py-0.5 rounded-full tf-fade-in">was {item.original_qty}</span>}
                          </p>
                          <p className="text-xs text-[#798397]">
                            {item.sku} · Size {item.size} · {money(item.price)} each{!isNew && <span className="text-[#98a2b6]"> (billed price)</span>}
                          </p>
                          {gone && <p className="text-[11px] text-[#b32642] mt-0.5">Product no longer in catalog — quantity can only go down</p>}
                          <StitchingSwitch item={item} store={useEditCartStore} />
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => updateQty(item.variant_id, item.qty - 1)}
                            disabled={item.qty <= 1}
                            className="w-7 h-7 rounded-lg border border-[#e5e9f0] bg-white hover:bg-[#f5f7fb] text-[#20283b] font-bold text-sm flex items-center justify-center transition-colors disabled:opacity-40"
                          >−</button>
                          <input
                            type="number"
                            min="1"
                            max={item.max_stock}
                            value={item.qty}
                            onChange={e => updateQty(item.variant_id, Number(e.target.value))}
                            className="w-12 text-center px-1 py-1 rounded-lg border border-[#e5e9f0] text-sm font-semibold focus:outline-none focus:border-[#237a59]"
                          />
                          <button
                            onClick={() => updateQty(item.variant_id, item.qty + 1)}
                            disabled={item.qty >= item.max_stock}
                            title={item.qty >= item.max_stock ? 'No more stock' : undefined}
                            className="w-7 h-7 rounded-lg border border-[#e5e9f0] bg-white hover:bg-[#f5f7fb] text-[#20283b] font-bold text-sm flex items-center justify-center transition-colors disabled:opacity-40"
                          >+</button>
                          <span className="w-20 text-right">
                            <span className="block text-sm font-bold text-[#20283b] tabular-nums">{money(item.qty * item.price + itemStitchTotal(item))}</span>
                            {itemStitchTotal(item) > 0 && (
                              <span className="block text-[10px] font-semibold text-[#6b3fc4] tabular-nums tf-fade-in">incl. {money(itemStitchTotal(item))} stitch</span>
                            )}
                          </span>
                          <button
                            onClick={() => removeItem(item.variant_id)}
                            title="Remove from bill"
                            className="p-1.5 rounded-lg hover:bg-[#fff0f1] text-[#b32642] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <StitchingPanel item={item} suggestions={savedMeasurements} customerName={customerName} startNo={stitchStartNo[item.variant_id]} store={useEditCartStore} />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Removed lines — undo */}
            <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${removed.length > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
              <div className="overflow-hidden min-h-0">
                <p className="text-[11px] font-bold text-[#798397] uppercase tracking-wider mt-4 mb-2">Removed (stock will be returned)</p>
                <div className="space-y-1.5">
                  {removed.map(o => (
                    <div key={o.sale_item_id} className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg border border-dashed border-[#f5c2c7] bg-[#fff8f8] tf-fade-in">
                      <span className="text-sm text-[#798397] line-through truncate">{o.name} · {o.size} × {o.qty}</span>
                      <button onClick={() => undoRemove(o)} className="shrink-0 inline-flex items-center gap-1 text-xs font-semibold text-[#3479e6] hover:underline">
                        <Undo2 className="w-3.5 h-3.5" /> Undo
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: money */}
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-5 sticky top-4">
            <h3 className="text-base font-bold text-[#20283b] mb-4 flex items-center gap-2"><PencilLine className="w-4 h-4 text-[#237a59]" /> Updated Bill</h3>

            <div className="space-y-3 text-sm">
              <div className={`overflow-hidden transition-all duration-200 ease-out ${stitchSum > 0 ? 'max-h-8 opacity-100' : 'max-h-0 opacity-0 -mt-3'}`}>
                <div className="flex justify-between text-[#798397]">
                  <span>Stitching charges</span>
                  <span className="font-semibold text-[#6b3fc4] tabular-nums">{money(stitchSum)}</span>
                </div>
              </div>
              <div className="flex justify-between text-[#798397]">
                <span>Subtotal</span>
                <span className="font-semibold text-[#20283b] tabular-nums">{money(sub)}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="text-[#798397]">Discount (₹)</span>
                <input
                  type="number" min="0" max={sub} step="0.01"
                  value={discount}
                  onChange={e => setDiscount(e.target.value)}
                  className="w-28 px-3 py-1.5 text-right rounded-lg border border-[#e5e9f0] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59]"
                />
              </div>

              <div className="pt-2 border-t border-[#e5e9f0] space-y-1">
                <div className="flex justify-between text-[#798397]">
                  <span>Old total</span>
                  <span className="tabular-nums line-through">{money(oldTotal)}</span>
                </div>
                <div className="flex justify-between items-baseline">
                  <span className="font-bold text-[#20283b]">New total</span>
                  <span className="text-xl font-black text-[#20283b] tabular-nums">{money(total)}</span>
                </div>
                <div className={`overflow-hidden transition-all duration-200 ${diff !== 0 ? 'max-h-6 opacity-100' : 'max-h-0 opacity-0'}`}>
                  <p className={`text-right text-xs font-bold tabular-nums ${diff > 0 ? 'text-[#b32642]' : 'text-[#16804a]'}`}>
                    {diff > 0 ? '+' : '−'}{money(Math.abs(diff))}
                  </p>
                </div>
              </div>

              <div className="flex justify-between text-[#798397]">
                <span>Already paid</span>
                <span className="font-semibold text-[#16804a] tabular-nums">{money(paid)}</span>
              </div>
              {oldDue > 0 && (
                <div className="flex justify-between text-[#798397]">
                  <span>Due before edit</span>
                  <span className="font-semibold text-[#b32642] tabular-nums">{money(oldDue)}</span>
                </div>
              )}

              {/* Customer owes more */}
              <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${balance > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden min-h-0">
                  <div className="p-3 rounded-xl bg-[#f3faf6] border border-[#cfe9db] space-y-2.5">
                    <div className="flex justify-between">
                      <span className="font-bold text-[#20283b]">Balance to pay</span>
                      <span className="font-black tabular-nums text-[#20283b]">{money(balance)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#798397] uppercase tracking-wide">Collect now (₹)</label>
                      <button type="button" onClick={() => setCollect(balance.toFixed(2))} className="text-[10px] font-semibold text-[#3479e6] hover:underline uppercase tracking-wide">
                        Collect full
                      </button>
                    </div>
                    <input
                      type="number" min="0" max={balance} step="0.01"
                      value={collect}
                      onFocus={e => e.target.select()}
                      onChange={e => setCollect(e.target.value)}
                      className={`w-full px-3 py-2 rounded-lg border text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 ${collectTooMuch ? 'border-[#b32642]' : 'border-[#e5e9f0] focus:border-[#237a59]'}`}
                    />
                    {collectTooMuch && <p className="text-[11px] text-[#b32642] tf-fade-in">Can&apos;t collect more than {money(balance)}</p>}
                    <div className={`grid transition-[grid-template-rows,opacity] duration-200 ${collectNum > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                      <div className="overflow-hidden min-h-0">
                        <Select value={collectMethod} onChange={setCollectMethod} options={PAY_METHODS.map(m => ({ value: m, label: m }))} searchable={false} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Customer paid too much */}
              <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${refund > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                <div className="overflow-hidden min-h-0">
                  <div className="p-3 rounded-xl bg-[#fff6e8] border border-[#f3d9ae] space-y-2.5">
                    <div className="flex justify-between">
                      <span className="font-bold text-[#9a5f10]">Return to customer</span>
                      <span className="font-black tabular-nums text-[#9a5f10]">{money(refund)}</span>
                    </div>
                    <label className="block text-xs font-bold text-[#798397] uppercase tracking-wide">Refund via</label>
                    <Select value={refundMethod} onChange={setRefundMethod} options={PAY_METHODS.map(m => ({ value: m, label: m }))} searchable={false} />
                  </div>
                </div>
              </div>

              <div className="flex justify-between px-3 py-2.5 rounded-lg bg-[#f9fafb] border border-[#eef1f6]">
                <span className="font-bold text-[#20283b]">Due after save</span>
                <span className={`font-black tabular-nums transition-colors ${dueAfter > 0 ? 'text-[#b32642]' : 'text-[#16804a]'}`}>{money(dueAfter)}</span>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#798397] uppercase tracking-wide mb-1.5">Reason (optional)</label>
                <textarea
                  value={reason}
                  onChange={e => setReason(e.target.value.slice(0, 500))}
                  rows={2}
                  placeholder="e.g. Customer exchanged size M for L"
                  className="w-full px-3 py-2 rounded-lg border border-[#e5e9f0] text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59]"
                />
              </div>

              <button
                onClick={handleReview}
                disabled={(!dirty && collectNum === 0) || items.length === 0 || collectTooMuch || conflict}
                className="w-full py-3.5 bg-[#237a59] hover:bg-[#1d6649] text-white font-bold rounded-xl text-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 shadow-md shadow-[#237a59]/20"
              >
                {dirty || collectNum > 0 ? 'Review & Save Changes' : 'No changes yet'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

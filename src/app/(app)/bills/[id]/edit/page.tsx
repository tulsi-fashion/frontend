'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Trash2, ShoppingCart, Undo2, PencilLine, RefreshCw, ArrowRight, Plus, Minus, ScanLine } from 'lucide-react';
import { api } from '../../../../../lib/api';
import { money, formatDate, cn } from '../../../../../lib/utils';
import { Product, Sale, StitchingSuggestion, MEASUREMENT_FIELDS, MeasurementKey } from '../../../../../types';
import StitchingPanel, { StitchingSwitch, defaultStitchLabel } from '../../../../../components/StitchingPanel';
import {
  useEditCartStore, BillableProduct, CartItem, PieceMeasurement,
  emptyPiece, resolvePieces, pieceHasValue, itemStitchTotal,
} from '../../../../../store/cartStore';
import {
  PageHeader, PageBody, Button, IconButton, Input, SearchInput, Textarea, Field, Card, CardHeader, Badge,
  EmptyState, Skeleton, Spinner, Alert, Segmented, Modal, showToast,
} from '../../../../../components/ui';

/** Row in the summary panel. */
function SumRow({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted">{label}</span>
      <span className="font-semibold text-ink tabular-nums">{children}</span>
    </div>
  );
}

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
        <PageHeader back={{ href: id ? `/bills/${id}` : '/bills', label: 'Back to bill' }} title="Edit bill" />
        <PageBody>
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
            <div className="space-y-5">
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-80 rounded-2xl" />
            </div>
            <div className="space-y-5">
              <Skeleton className="h-28 rounded-2xl" />
              <Skeleton className="h-96 rounded-2xl" />
            </div>
          </div>
        </PageBody>
      </div>
    );
  }

  const changes = confirmOpen ? lineChanges() : [];
  const canReview = !((!dirty && collectNum === 0) || items.length === 0 || collectTooMuch || conflict);
  const payOptions = PAY_METHODS.map(m => ({ value: m, label: m === 'Bank Transfer' ? 'Bank' : m }));

  return (
    <div>
      <PageHeader
        back={{ href: `/bills/${sale.id}`, label: 'Back to bill' }}
        title="Edit bill"
        meta={
          <>
            <span className="font-mono text-sm font-semibold text-primary bg-primary-soft px-2 py-0.5 rounded-md">{sale.invoice_no}</span>
            {Number(sale.edit_count) > 0 && (
              <Badge tone="warning">Edited {sale.edit_count} time{Number(sale.edit_count) > 1 ? 's' : ''}</Badge>
            )}
          </>
        }
        subtitle="Change items, quantities or discount. Stock is adjusted when you save."
        actions={
          <div className={cn('transition-all duration-200', dirty ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-1 pointer-events-none')}>
            <Button variant="secondary" icon={Undo2} onClick={resetAll}>Reset all changes</Button>
          </div>
        }
      />

      {/* Confirm */}
      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Confirm bill changes"
        description={<>Invoice <span className="font-mono">{sale.invoice_no}</span></>}
        icon={PencilLine}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmOpen(false)} disabled={submitting}>Back</Button>
            <Button onClick={handleSave} loading={submitting}>{submitting ? 'Saving…' : 'Save changes'}</Button>
          </>
        }
      >
        <div className="space-y-5 text-sm">
          {changes.length > 0 && (
            <div>
              <p className="text-[13px] font-medium text-ink-2 mb-2">Item changes</p>
              <ul className="rounded-xl border border-line divide-y divide-line-soft">
                {changes.map((c, i) => (
                  <li key={c.key} className="flex items-center justify-between gap-3 px-3.5 py-2.5 tf-list-in" style={{ animationDelay: `${i * 30}ms` }}>
                    <span className="min-w-0 truncate">
                      <span className="font-medium text-ink">{c.name}</span>
                      <span className="text-muted"> · {c.size}</span>
                    </span>
                    {c.kind === 'added' && <Badge tone="success">Added ×{c.to}</Badge>}
                    {c.kind === 'removed' && <Badge tone="danger">Removed ×{c.from} · back to stock</Badge>}
                    {c.kind === 'qty' && <Badge tone="warning">Qty {c.from} → {c.to}</Badge>}
                    {c.kind === 'stitching' && <Badge tone="warning">Stitching changed</Badge>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="rounded-xl bg-soft border border-line-soft p-4 space-y-2.5">
            <div className="flex justify-between gap-3"><span className="text-muted">Bill total</span>
              <span className="tabular-nums text-muted flex items-center gap-1.5">{money(oldTotal)} <ArrowRight className="w-3.5 h-3.5 text-faint" /> <span className="font-semibold text-ink">{money(total)}</span></span>
            </div>
            <div className="flex justify-between gap-3"><span className="text-muted">Already paid</span><span className="font-semibold tabular-nums text-success">{money(paid)}</span></div>
            {refund > 0 && (
              <div className="flex justify-between gap-3 px-3 py-2 -mx-1 rounded-lg bg-warning-soft border border-warning-line">
                <span className="font-medium text-warning">Return to customer ({refundMethod})</span>
                <span className="font-bold tabular-nums text-warning">{money(refund)}</span>
              </div>
            )}
            {collectNum > 0 && (
              <div className="flex justify-between gap-3"><span className="text-muted">Collect now ({collectMethod})</span><span className="font-semibold tabular-nums text-success">{money(collectNum)}</span></div>
            )}
            <div className="flex justify-between items-baseline gap-3 pt-2.5 border-t border-line">
              <span className="font-medium text-ink">Due after save</span>
              <span className={cn('text-lg font-bold tabular-nums', dueAfter > 0 ? 'text-danger' : 'text-success')}>{money(dueAfter)}</span>
            </div>
          </div>
        </div>
      </Modal>

      <PageBody>
        {/* Conflict banner */}
        <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${conflict ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 -mt-5'}`}>
          <div className="overflow-hidden min-h-0">
            <Alert
              tone="warning"
              title="This bill changed after you opened it"
              action={<Button size="sm" variant="secondary" icon={RefreshCw} onClick={load}>Reload</Button>}
            >
              Reload to get the latest version before saving.
            </Alert>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
          {/* LEFT: product search + items */}
          <div className="space-y-5 min-w-0">
            {/* Product search */}
            <div ref={searchBoxRef} className="relative z-10">
              <Card padding="md">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="w-9 h-9 rounded-xl bg-primary text-white flex items-center justify-center shadow-sm shadow-primary/20">
                      <ScanLine className="w-[18px] h-[18px]" />
                    </span>
                    <div>
                      <h2 className="text-[15px] font-semibold text-ink leading-snug">Add products</h2>
                      <p className="text-xs text-muted">Search by name, SKU or scan a barcode</p>
                    </div>
                  </div>
                  {searchLoading && (
                    <span className="text-xs text-muted flex items-center gap-1.5 tf-fade-in">
                      <Spinner className="w-3.5 h-3.5 border-[1.5px]" /> Searching…
                    </span>
                  )}
                </div>
                <SearchInput
                  value={searchQuery}
                  onChange={v => {
                    setSearchQuery(v);
                    if (!v.trim()) { searchIdRef.current++; setSearchResults([]); setSearchLoading(false); }
                  }}
                  placeholder="Search by name, SKU, barcode… (or scan)"
                  className="h-12! text-[15px]"
                />
                {searchResults.length > 0 && (
                  <div className="mt-3 rounded-xl border border-line divide-y divide-line-soft max-h-72 overflow-y-auto tf-drop-in">
                    {searchResults.map((p, i) => {
                      const out = p.stock <= 0;
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between gap-3 px-3 py-2.5 hover:bg-soft transition-colors tf-list-in"
                          style={{ animationDelay: `${Math.min(i, 8) * 25}ms` }}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-ink truncate">
                              {p.name} <span className="text-muted font-normal">· Size {p.size}</span>
                            </p>
                            <p className="text-xs text-muted mt-0.5 flex items-center gap-2 flex-wrap">
                              <span className="font-mono">{p.sku}</span>
                              <span className="font-semibold text-ink tabular-nums">{money(p.selling_price)}</span>
                              {out
                                ? <Badge tone="danger">Out of stock</Badge>
                                : <span>In stock: <span className="font-semibold text-ink tabular-nums">{p.stock}</span></span>}
                            </p>
                          </div>
                          <Button size="sm" icon={Plus} onClick={() => handleAdd(p)} disabled={out} className="shrink-0">
                            Add
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* Items */}
            <Card padding="md">
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2">
                    Items
                    <Badge tone={items.length ? 'primary' : 'neutral'}>{items.length}</Badge>
                  </span>
                }
              />
              {items.length === 0 ? (
                <EmptyState
                  icon={ShoppingCart}
                  title="No items on this bill"
                  description="A bill needs at least one item. Add a product or undo a removal below."
                  compact
                />
              ) : (
                <div className="space-y-2.5">
                  {items.map(item => {
                    const isNew = !item.sale_item_id;
                    const qtyChanged = !isNew && item.original_qty !== item.qty;
                    const gone = !!item.sale_item_id && unavailable.has(item.sale_item_id);
                    const stitch = itemStitchTotal(item);
                    return (
                      <div
                        key={item.variant_id}
                        className={cn(
                          'p-3.5 rounded-xl border transition-colors duration-300 tf-list-in',
                          item.stitching ? 'bg-primary-soft/40 border-primary-line' : isNew ? 'bg-success-soft/40 border-success-line' : 'bg-surface border-line',
                        )}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-ink flex items-center gap-1.5 flex-wrap">
                              <span className="truncate">{item.name}</span>
                              {isNew && <Badge tone="success">New</Badge>}
                              {qtyChanged && <Badge tone="warning" className="tf-fade-in">was {item.original_qty}</Badge>}
                            </p>
                            <p className="text-xs text-muted mt-0.5">
                              <span className="font-mono">{item.sku}</span> · Size {item.size} · <span className="tabular-nums">{money(item.price)}</span> each
                              {!isNew && <span className="text-faint"> (billed price)</span>}
                            </p>
                            {gone && <p className="text-xs text-danger mt-1">Product no longer in catalog — quantity can only go down</p>}
                            <StitchingSwitch item={item} store={useEditCartStore} />
                          </div>
                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            <div className="inline-flex items-center rounded-lg border border-line bg-surface shadow-card">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQty(item.variant_id, item.qty - 1)}
                                disabled={item.qty <= 1}
                                className="w-8 h-8 flex items-center justify-center text-muted hover:text-ink hover:bg-subtle rounded-l-lg active:scale-90 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <input
                                type="number"
                                min="1"
                                max={item.max_stock}
                                value={item.qty}
                                onChange={e => updateQty(item.variant_id, Number(e.target.value))}
                                aria-label="Quantity"
                                className="w-11 h-8 text-center text-sm font-semibold text-ink tabular-nums bg-transparent border-x border-line-soft focus:outline-none focus:bg-primary-soft/50 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                              />
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() => updateQty(item.variant_id, item.qty + 1)}
                                disabled={item.qty >= item.max_stock}
                                title={item.qty >= item.max_stock ? 'No more stock' : undefined}
                                className="w-8 h-8 flex items-center justify-center text-muted hover:text-ink hover:bg-subtle rounded-r-lg active:scale-90 transition-colors disabled:opacity-40 disabled:pointer-events-none"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <span className="w-24 text-right">
                              <span className="block text-sm font-semibold text-ink tabular-nums">{money(item.qty * item.price + stitch)}</span>
                              {stitch > 0 && (
                                <span className="block text-[11px] text-primary tabular-nums tf-fade-in">incl. {money(stitch)} stitch</span>
                              )}
                            </span>
                            <IconButton icon={Trash2} label="Remove from bill" variant="danger" size="sm" onClick={() => removeItem(item.variant_id)} />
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
                  <p className="text-[13px] font-medium text-ink-2 mt-5 mb-2">
                    Removed <span className="font-normal text-muted">— stock will be returned</span>
                  </p>
                  <div className="space-y-1.5">
                    {removed.map(o => (
                      <div key={o.sale_item_id} className="flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl border border-dashed border-danger-line bg-danger-soft/50 tf-list-in">
                        <span className="text-sm text-muted line-through truncate">{o.name} · {o.size} × {o.qty}</span>
                        <Button size="xs" variant="ghost" icon={Undo2} onClick={() => undoRemove(o)} className="text-primary hover:text-primary">Undo</Button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Card>
          </div>

          {/* RIGHT: customer (fixed) + money (sticky on desktop) */}
          <div className="lg:sticky lg:top-4 space-y-5">
            {/* Customer is fixed on an issued bill */}
            <Card padding="md">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-muted">Customer</p>
                  <p className="text-[15px] font-semibold text-ink truncate">{sale.customer_name || 'Walk-in'}</p>
                  <p className="text-xs text-muted tabular-nums mt-0.5">{sale.customer_phone ? `+91 ${sale.customer_phone}` : '—'}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-xs text-muted">Billed on</p>
                  <p className="text-sm font-medium text-ink">{formatDate(sale.date)}</p>
                  {sale.time && <p className="text-xs text-muted tabular-nums mt-0.5">{sale.time.slice(0, 5)}</p>}
                </div>
              </div>
            </Card>

            <Card padding="none">
              <CardHeader bordered icon={PencilLine} title="Updated bill" actions={dirty ? <Badge tone="warning" dot className="tf-fade-in">Unsaved</Badge> : undefined} />
              <div className="p-5 space-y-3">
                <div className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${stitchSum > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 -mt-3'}`}>
                  <div className="overflow-hidden min-h-0">
                    <SumRow label="Stitching charges">{money(stitchSum)}</SumRow>
                  </div>
                </div>
                <SumRow label="Subtotal">{money(sub)}</SumRow>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <label htmlFor="edit-discount" className="text-muted">Discount</label>
                  <Input
                    id="edit-discount"
                    type="number" min="0" max={sub} step="0.01"
                    prefix="₹"
                    inputSize="sm"
                    wrapperClassName="w-32"
                    className="text-right font-semibold tabular-nums"
                    value={discount}
                    onChange={e => setDiscount(e.target.value)}
                  />
                </div>

                <div className="pt-4 mt-1 border-t border-line">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted">Old total</span>
                    <span className="tabular-nums text-muted line-through">{money(oldTotal)}</span>
                  </div>
                  <div className="flex items-end justify-between gap-3 mt-1">
                    <span className="text-sm font-medium text-ink-2 pb-1">New total</span>
                    <span key={total} className="text-3xl font-bold text-ink tabular-nums tracking-tight tf-fade-in">{money(total)}</span>
                  </div>
                  <div className={`grid transition-[grid-template-rows,opacity] duration-200 ${diff !== 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                    <div className="overflow-hidden min-h-0">
                      <p className="text-right mt-1">
                        <Badge tone={diff > 0 ? 'danger' : 'success'}>
                          <span className="tabular-nums">{diff > 0 ? '+' : '−'}{money(Math.abs(diff))}</span>
                        </Badge>
                      </p>
                    </div>
                  </div>
                </div>

                <SumRow label="Already paid"><span className="text-success">{money(paid)}</span></SumRow>
                {oldDue > 0 && <SumRow label="Due before edit"><span className="text-danger">{money(oldDue)}</span></SumRow>}

                {/* Customer owes more */}
                <div className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out ${balance > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 -mt-3'}`}>
                  <div className="overflow-hidden min-h-0">
                    <div className="p-3.5 rounded-xl bg-soft border border-line space-y-3">
                      <div className="flex justify-between items-baseline">
                        <span className="text-sm font-medium text-ink">Balance to pay</span>
                        <span className="font-bold tabular-nums text-danger">{money(balance)}</span>
                      </div>
                      <Field
                        label="Collect now"
                        htmlFor="edit-collect"
                        error={collectTooMuch ? <>Can&apos;t collect more than {money(balance)}</> : undefined}
                        action={
                          <button type="button" onClick={() => setCollect(balance.toFixed(2))} className="font-medium text-primary hover:underline">
                            Collect full
                          </button>
                        }
                      >
                        <Input
                          id="edit-collect"
                          type="number" min="0" max={balance} step="0.01"
                          prefix="₹"
                          invalid={collectTooMuch}
                          className="font-semibold tabular-nums"
                          value={collect}
                          onFocus={e => e.target.select()}
                          onChange={e => setCollect(e.target.value)}
                        />
                      </Field>
                      <div className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ${collectNum > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 -mt-3'}`}>
                        <div className="overflow-hidden min-h-0">
                          <Field label="Collect via">
                            <Segmented block size="sm" value={collectMethod} onChange={setCollectMethod} options={payOptions} />
                          </Field>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Customer paid too much */}
                <div className={`grid transition-[grid-template-rows,opacity,margin] duration-300 ease-out ${refund > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 -mt-3'}`}>
                  <div className="overflow-hidden min-h-0">
                    <div className="p-3.5 rounded-xl bg-warning-soft border border-warning-line space-y-3">
                      <div className="flex justify-between items-baseline">
                        <span className="text-sm font-medium text-warning">Return to customer</span>
                        <span className="font-bold tabular-nums text-warning">{money(refund)}</span>
                      </div>
                      <Field label="Refund via">
                        <Segmented block size="sm" value={refundMethod} onChange={setRefundMethod} options={payOptions} />
                      </Field>
                    </div>
                  </div>
                </div>

                <div className="flex justify-between items-center px-3.5 py-2.5 rounded-xl bg-soft border border-line-soft text-sm">
                  <span className="font-medium text-ink">Due after save</span>
                  <span className={cn('font-bold tabular-nums transition-colors duration-200', dueAfter > 0 ? 'text-danger' : 'text-success')}>{money(dueAfter)}</span>
                </div>

                <Field label="Reason" hint="Optional — shown in the bill's edit history">
                  <Textarea
                    value={reason}
                    onChange={e => setReason(e.target.value.slice(0, 500))}
                    rows={2}
                    placeholder="e.g. Customer exchanged size M for L"
                    className="min-h-0! resize-none"
                  />
                </Field>

                <div className="pt-1">
                  <Button size="lg" block disabled={!canReview} onClick={handleReview}>
                    {dirty || collectNum > 0 ? 'Review & save changes' : 'No changes yet'}
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </PageBody>
    </div>
  );
}

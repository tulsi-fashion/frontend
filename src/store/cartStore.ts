import { create, StateCreator, UseBoundStore, StoreApi } from 'zustand';
import { MEASUREMENT_FIELDS, MeasurementKey } from '../types';

/** Measurements for one stitched piece. Values are kept as strings while editing. */
export interface PieceMeasurement {
  label: string;
  /** false → label field shows the auto default ("<customer> Stitching <n>") */
  label_touched: boolean;
  values: Record<MeasurementKey, string>;
  notes: string;
  /** Stitching charge for this piece (₹), added to the bill */
  price: string;
  /** Pieces 2+ only: reuse piece 1's measurements instead of their own */
  same_as_first: boolean;
}

export interface CartItem {
  product_id: string; variant_id: string; sku: string; barcode: string; name: string;
  size: string; qty: number; price: number; cost: number; photo_url?: string;
  max_stock: number;
  stitching: boolean;
  measurements: PieceMeasurement[];
  /** Edit mode only: this line already exists on the bill (price/cost stay as billed) */
  sale_item_id?: string;
  /** Edit mode only: qty when the bill was opened for editing */
  original_qty?: number;
}

export interface BillableProduct {
  id: string;
  product_id?: string;
  sku: string;
  barcode: string;
  name: string;
  size: string;
  purchase_price: number;
  selling_price: number;
  stock: number;
  photo_url?: string;
}

export function emptyPiece(index: number): PieceMeasurement {
  const values = Object.fromEntries(MEASUREMENT_FIELDS.map(f => [f.key, ''])) as Record<MeasurementKey, string>;
  return { label: '', label_touched: false, values, notes: '', price: '0', same_as_first: index > 0 };
}

/** Grow/shrink the per-piece list so it always matches qty. */
function fitPieces(list: PieceMeasurement[], qty: number): PieceMeasurement[] {
  if (list.length === qty) return list;
  if (list.length > qty) return list.slice(0, qty);
  return [...list, ...Array.from({ length: qty - list.length }, (_, i) => emptyPiece(list.length + i))];
}

/** Piece measurements with "same as first" resolved — what actually gets saved. */
export function resolvePieces(item: CartItem): PieceMeasurement[] {
  const first = item.measurements[0];
  return item.measurements.map((p, i) =>
    i > 0 && p.same_as_first && first ? { ...first, same_as_first: true, price: p.price } : p
  );
}

/** Total stitching charge for one cart line (0 when stitching is off). */
export function itemStitchTotal(item: CartItem): number {
  if (!item.stitching) return 0;
  return item.measurements.slice(0, item.qty).reduce((sum, p) => sum + Math.max(0, Number(p.price) || 0), 0);
}

export function pieceHasValue(p: PieceMeasurement): boolean {
  return Object.values(p.values).some(v => Number(v) > 0);
}

interface CartStore {
  items: CartItem[];
  addItem: (product: BillableProduct) => void;
  removeItem: (variantId: string) => void;
  updateQty: (variantId: string, qty: number) => void;
  setStitching: (variantId: string, on: boolean) => void;
  updatePiece: (variantId: string, index: number, patch: Partial<PieceMeasurement>) => void;
  clearCart: () => void;
  /** Replace the whole cart (used to load a bill for editing) */
  setItems: (items: CartItem[]) => void;
  /** Items + stitching charges */
  subtotal: () => number;
  stitchingTotal: () => number;
  totalCogs: () => number;
}

const cartCreator: StateCreator<CartStore> = (set, get) => ({
  items: [],
  addItem: (product) => {
    const items = get().items;
    const variantId = product.id;
    const existing = items.find(i => i.variant_id === variantId);
    if (existing) {
      const newQty = Math.min(existing.qty + 1, existing.max_stock);
      set({ items: items.map(i => i.variant_id === variantId ? { ...i, qty: newQty, measurements: fitPieces(i.measurements, newQty) } : i) });
    } else {
      set({
        items: [...items, {
          product_id: product.product_id || product.id,
          variant_id: variantId,
          sku: product.sku,
          barcode: product.barcode,
          name: product.name,
          size: product.size,
          qty: 1,
          price: product.selling_price,
          cost: product.purchase_price,
          photo_url: product.photo_url,
          max_stock: product.stock,
          stitching: false,
          measurements: [emptyPiece(0)],
        }],
      });
    }
  },
  removeItem: (variantId) => set({ items: get().items.filter(i => i.variant_id !== variantId) }),
  updateQty: (variantId, qty) => set({
    items: get().items.map(i => {
      if (i.variant_id !== variantId) return i;
      const q = Math.max(1, Math.min(qty, i.max_stock));
      return { ...i, qty: q, measurements: fitPieces(i.measurements, q) };
    }),
  }),
  setStitching: (variantId, on) => set({
    items: get().items.map(i => i.variant_id === variantId ? { ...i, stitching: on, measurements: fitPieces(i.measurements, i.qty) } : i),
  }),
  updatePiece: (variantId, index, patch) => set({
    items: get().items.map(i => {
      if (i.variant_id !== variantId) return i;
      const measurements = i.measurements.map((p, idx) => idx === index ? { ...p, ...patch, values: { ...p.values, ...(patch.values || {}) } } : p);
      return { ...i, measurements };
    }),
  }),
  clearCart: () => set({ items: [] }),
  setItems: (items) => set({ items }),
  subtotal: () => get().items.reduce((sum, i) => sum + i.qty * i.price + itemStitchTotal(i), 0),
  stitchingTotal: () => get().items.reduce((sum, i) => sum + itemStitchTotal(i), 0),
  totalCogs: () => get().items.reduce((sum, i) => sum + i.qty * i.cost, 0),
});

export type CartStoreHook = UseBoundStore<StoreApi<CartStore>>;

/** POS cart (New Bill page) */
export const useCartStore: CartStoreHook = create<CartStore>()(cartCreator);

/** Separate cart for the Edit Bill page so editing never touches a bill in progress at the counter */
export const useEditCartStore: CartStoreHook = create<CartStore>()(cartCreator);

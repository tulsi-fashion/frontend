'use client';
import { Fragment, useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  Printer, Plus, Trash2, RefreshCw, Package, X, ImageIcon, Eye, SlidersHorizontal,
  CheckCircle2, ScanBarcode, ChevronLeft, ChevronRight, ChevronDown, Pencil, Minus,
  Loader2 as Loader2Icon,
} from 'lucide-react';
import ImageUpload from '../../../components/ui/ImageUpload';
import {
  PageHeader, PageBody, Button, ButtonLink, IconButton, Input, SearchInput, Textarea, Checkbox,
  Field, FormGrid, FormSection, Card, CardHeader, Badge, StatusBadge, EmptyState, SkeletonRows, RefreshBar,
  Chip, Modal, ConfirmDialog, TableWrap, THead, Th, TBody, Tr, Td, Select, MultiSelect, showToast,
} from '../../../components/ui';
import { api } from '../../../lib/api';
import { cn, money, today } from '../../../lib/utils';
import { Product, ProductVariant } from '../../../types';
import { useMasterDropdown } from '../../../lib/useMasterDropdown';
import { useLoadPhase } from '../../../lib/hooks';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

type SizeVariant = { size_id: string; size_name: string; qty: string; purchase_price: string; selling_price: string; useSharedPrice: boolean; useMainPhoto: boolean; photo_urls: string[] };
type CreatedVariant = { id: string; size: string; size_id: string; barcode: string; stock: number; purchase_price: number | null; selling_price: number | null };
type CreatedResult = { name: string; sku: string; variants: CreatedVariant[] };
type DrawerMode = 'add' | 'edit';
type FlatRow = {
  product: Product;
  variant: ProductVariant;
  size_name: string;
  category_name: string;
  effective_purchase_price: number;
  effective_selling_price: number;
};

const EMPTY_FORM = { name: '', category_id: '', vendor_id: '', purchase_price: '', selling_price: '', notes: '', photo_url: '', photo_urls: [] as string[] };
const EMPTY_EDIT = { name: '', category_id: '', vendor_id: '', purchase_price: '', selling_price: '', notes: '', photo_url: '', photo_urls: [] as string[] };

type EditVariant = {
  id: string;
  size_id: string;
  size_name: string;
  barcode: string;
  stock: number;
  purchase_price: string;
  selling_price: string;
  useSharedPrice: boolean;
  photo_urls: string[];
  useMainPhoto: boolean;
  isNew?: boolean;
};

const BLOCKED_KEYS = new Set(['e', 'E', '+', '-']);
const onPriceKey = (e: React.KeyboardEvent<HTMLInputElement>) => { if (BLOCKED_KEYS.has(e.key)) e.preventDefault(); };
const cleanPrice = (v: string) => v.replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1');


/** On/off toggle with an in-knob spinner while the request runs (kit Switch has no busy state). */
function BusySwitch({ on, busy, onClick, title }: { on: boolean; busy?: boolean; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-busy={busy}
      disabled={busy}
      title={title}
      aria-label={title}
      onClick={onClick}
      className={cn(
        'relative inline-flex items-center w-10 h-[22px] p-[2px] rounded-full shrink-0 transition-colors duration-300 ease-out',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
        on ? 'bg-primary' : 'bg-line-strong',
        busy ? 'cursor-wait' : 'active:scale-95',
      )}
    >
      <span
        className={cn(
          'w-[18px] h-[18px] rounded-full bg-white shadow-sm flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)]',
          on && 'translate-x-[18px]',
        )}
      >
        {busy && <Loader2Icon className={cn('w-3 h-3 animate-spin', on ? 'text-primary' : 'text-faint')} />}
      </span>
    </button>
  );
}

/** Table cell whose content smoothly expands / collapses (variant sub-rows). */
function CollapseCell({ open, children, className, align, colSpan }: {
  open: boolean; children?: React.ReactNode; className?: string; align?: 'left' | 'right' | 'center'; colSpan?: number;
}) {
  return (
    <Td align={align} colSpan={colSpan} className={cn('py-0', className)}>
      <div
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(.4,0,.2,1)]',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden min-h-0">
          <div className="py-2">{children}</div>
        </div>
      </div>
    </Td>
  );
}

/** Icon-only link styled like the kit's ghost IconButton. */
function IconLink({ href, label, icon: Icon }: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="inline-flex items-center justify-center w-8 h-8 rounded-lg shrink-0 text-muted hover:bg-subtle hover:text-ink active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
    >
      <Icon className="w-4 h-4" />
    </Link>
  );
}

function StockPill({ stock }: { stock: number }) {
  if (stock === 0) return <StatusBadge status="out_of_stock" label="Out" />;
  if (stock <= 2) return <Badge tone="warning" dot className="tabular-nums">{stock}</Badge>;
  return <Badge tone="success" dot className="tabular-nums">{stock}</Badge>;
}

function Thumb({ src, alt = '', size = 'md', dim }: { src?: string; alt?: string; size?: 'sm' | 'md'; dim?: boolean }) {
  const box = size === 'sm' ? 'w-8 h-8 rounded-md' : 'w-11 h-11 rounded-xl';
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={cn(box, 'object-cover border border-line shrink-0', dim && 'opacity-40 grayscale')} />;
  }
  return (
    <div className={cn(box, 'bg-subtle border border-line-soft flex items-center justify-center shrink-0', dim && 'opacity-50')}>
      <ImageIcon className={size === 'sm' ? 'w-3.5 h-3.5 text-faint' : 'w-4 h-4 text-faint'} />
    </div>
  );
}

/** Compact page list: 1 … (page-1) page (page+1) … last */
function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  const pages: (number | 'dots')[] = [];
  const win = 1;
  const start = Math.max(2, page - win);
  const end = Math.min(totalPages - 1, page + win);
  pages.push(1);
  if (start > 2) pages.push('dots');
  for (let i = start; i <= end; i++) pages.push(i);
  if (end < totalPages - 1) pages.push('dots');
  if (totalPages > 1) pages.push(totalPages);
  return (
    <div className="flex items-center gap-1">
      <IconButton icon={ChevronLeft} label="Previous page" variant="secondary" size="sm" className="w-8 h-8" onClick={() => onChange(page - 1)} disabled={page <= 1} />
      {pages.map((pg, i) =>
        pg === 'dots' ? (
          <span key={`d-${i}`} className="px-1 text-faint select-none">…</span>
        ) : (
          <button
            key={pg}
            type="button"
            onClick={() => onChange(pg)}
            aria-current={page === pg ? 'page' : undefined}
            className={cn(
              'min-w-8 h-8 px-2 rounded-lg text-[13px] font-medium tabular-nums transition-colors',
              page === pg ? 'bg-primary text-white shadow-sm shadow-primary/20' : 'text-muted hover:bg-subtle hover:text-ink',
            )}
          >
            {pg}
          </button>
        ),
      )}
      <IconButton icon={ChevronRight} label="Next page" variant="secondary" size="sm" className="w-8 h-8" onClick={() => onChange(page + 1)} disabled={page >= totalPages} />
    </div>
  );
}

/** Per-size price override + photo override controls, shared by the add and edit forms. */
function VariantOverrides({
  useSharedPrice, sellingPrice, purchasePrice, mainSelling, mainPurchase,
  onShared, onSelling, onPurchase,
  useMainPhoto, photoUrls, onMainPhoto, onRemovePhoto, onAddPhotos,
}: {
  useSharedPrice: boolean; sellingPrice: string; purchasePrice: string; mainSelling: string; mainPurchase: string;
  onShared: (v: boolean) => void; onSelling: (v: string) => void; onPurchase: (v: string) => void;
  useMainPhoto: boolean; photoUrls: string[]; onMainPhoto: (v: boolean) => void;
  onRemovePhoto: (url: string) => void; onAddPhotos: (urls: string[]) => void;
}) {
  return (
    <div className="mt-3 pt-3 border-t border-line-soft space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Checkbox
          label={<span className="text-[13px] font-normal text-ink-2">Use main price</span>}
          checked={useSharedPrice}
          onChange={e => onShared(e.target.checked)}
        />
        {useSharedPrice && mainSelling && (
          <span className="text-[13px] font-semibold text-ink tabular-nums tf-fade-in">₹ {mainSelling}</span>
        )}
      </div>
      {!useSharedPrice && (
        <div className="grid grid-cols-2 gap-3 max-w-sm tf-fade-in">
          <Field label="Selling price">
            <Input
              inputSize="sm" prefix="₹" type="number" min="0" step="0.01"
              value={sellingPrice}
              onKeyDown={onPriceKey}
              onChange={e => onSelling(cleanPrice(e.target.value))}
              placeholder={mainSelling || '0.00'}
              className="tabular-nums"
            />
          </Field>
          <Field label="Purchase price">
            <Input
              inputSize="sm" prefix="₹" type="number" min="0" step="0.01"
              value={purchasePrice}
              onKeyDown={onPriceKey}
              onChange={e => onPurchase(cleanPrice(e.target.value))}
              placeholder={mainPurchase || '0.00'}
              className="tabular-nums"
            />
          </Field>
        </div>
      )}
      <Checkbox
        label={<span className="text-[13px] font-normal text-ink-2">Use main photos</span>}
        checked={useMainPhoto}
        onChange={e => onMainPhoto(e.target.checked)}
      />
      {!useMainPhoto && (
        <div className="tf-fade-in">
          <ImageUpload
            label=""
            multiple
            existingUrls={photoUrls}
            onRemoveExisting={onRemovePhoto}
            onMultipleChange={onAddPhotos}
            folder="products/variants"
          />
        </div>
      )}
    </div>
  );
}


function flattenProducts(products: Product[]): FlatRow[] {
  const rows: FlatRow[] = [];
  for (const p of products) {
    const categoryName = p.category_info?.name || '—';
    if (!p.variants || p.variants.length === 0) {
      rows.push({
        product: p,
        variant: { id: '', product_id: p.id, size_id: '', barcode: '—', purchase_price: null, selling_price: null, stock: 0, reorder_level: 0, is_active: p.is_active, is_deleted: false },
        size_name: '—',
        category_name: categoryName,
        effective_purchase_price: p.purchase_price,
        effective_selling_price: p.selling_price,
      });
    } else {
      for (const v of p.variants) {
        rows.push({
          product: p,
          variant: v,
          size_name: v.size_info?.name || '—',
          category_name: categoryName,
          effective_purchase_price: v.purchase_price ?? p.purchase_price,
          effective_selling_price: v.selling_price ?? p.selling_price,
        });
      }
    }
  }
  return rows;
}

type VendorOption = { id: string; name: string; phone: string; vendor_code?: string | null };
type ProductVendor = NonNullable<Product['vendor_info']>;

/** Vendor picker options: every active vendor, plus the product's current vendor when it is no longer active. */
function vendorSelectOptions(vendors: VendorOption[], current?: ProductVendor | null) {
  const label = (v: { name: string; vendor_code?: string | null }) => (v.vendor_code ? `${v.vendor_code} · ${v.name}` : v.name);
  const opts = vendors.map(v => ({ value: v.id, label: label(v), hint: v.phone }));
  if (current && !vendors.some(v => v.id === current.id)) {
    opts.push({ value: current.id, label: `${label(current)} (${current.is_deleted ? 'deleted' : 'inactive'})`, hint: current.phone });
  }
  return opts;
}

export default function ProductsPage() {
  const [products, setProducts]     = useState<Product[]>([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [page, setPage]             = useState(1);
  const [limit, setLimit]           = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal]           = useState(0);
  const tableRef = useRef<HTMLDivElement>(null);

  const [stockInputs, setStockInputs] = useState<Record<string, string>>({});
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [togglingVariantId, setTogglingVariantId] = useState<string | null>(null);
  const [deletingVariantId, setDeletingVariantId] = useState<string | null>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [confirmTarget, setConfirmTarget] = useState<
    { kind: 'product'; id: string } | { kind: 'variant'; variantId: string; productId: string } | null
  >(null);

  const [showFilters, setShowFilters] = useState(false);
  const [filterCategory, setFilterCategory] = useState('');
  const [filterSizes, setFilterSizes] = useState<string[]>([]);
  const [filterPriceMin, setFilterPriceMin] = useState('');
  const [filterPriceMax, setFilterPriceMax] = useState('');
  const [filterStock, setFilterStock] = useState<'' | 'in_stock' | 'low_stock' | 'out_of_stock'>('');
  const [filterStatus, setFilterStatus] = useState<'' | 'active' | 'inactive'>('');

  function toggleExpand(productId: string) {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  }

  const [drawerOpen, setDrawerOpen]     = useState(false);
  const [drawerMode, setDrawerMode]     = useState<DrawerMode>('add');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  const { items: categoryOptions } = useMasterDropdown('/api/categories');
  const { items: sizeOptions }     = useMasterDropdown('/api/sizes');

  // Every active vendor (no pagination) for the searchable vendor picker
  const [vendorOptions, setVendorOptions] = useState<VendorOption[]>([]);
  useEffect(() => {
    let cancelled = false;
    api.get('/api/vendors/options')
      .then(res => { if (!cancelled) setVendorOptions(Array.isArray(res?.success?.data?.vendors) ? res.success.data.vendors : []); })
      .catch(() => { /* picker just stays empty */ });
    return () => { cancelled = true; };
  }, []);
  const [form, setForm]           = useState(EMPTY_FORM);
  const [variants, setVariants]   = useState<SizeVariant[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors]       = useState<Record<string, string>>({});
  const [createdResult, setCreatedResult] = useState<CreatedResult | null>(null);

  const [editForm, setEditForm]   = useState(EMPTY_EDIT);
  const [editVariants, setEditVariants] = useState<EditVariant[]>([]);
  const [editErrors, setEditErrors] = useState<Record<string, string>>({});

  const loadProducts = useCallback(async (q = '', p = 1, l = limit) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search: q,
        page: String(p),
        limit: String(l),
        show_inactive: 'true',
      });
      const res = await api.get(`/api/products?${params}`);
      if (res?.error) {
        showToast(res.error.message || 'Failed to load products', 'error');
        setProducts([]);
        return;
      }
      const data = res?.success?.data;
      setProducts(Array.isArray(data?.products) ? data.products : []);
      setTotalPages(data?.totalPages ?? 1);
      setTotal(data?.total ?? 0);
    } catch {
      showToast('Failed to load products', 'error');
    } finally {
      setLoading(false);
    }
  }, [limit]);

  const { initialLoading, refreshing } = useLoadPhase(loading);

  useEffect(() => {
    if (categoryOptions.length && !form.category_id) {
      setForm(f => ({ ...f, category_id: categoryOptions[0].id }));
    }
  }, [categoryOptions, form.category_id]);

  // One load per change. Opening the page or revisiting the tab reloads the page you were on;
  // a new search / page size goes back to page 1 (search is debounced).
  const lastQuery = useRef<string | null>(null);
  useEffect(() => {
    const key = `${search}|${limit}`;
    const changed = lastQuery.current !== null && lastQuery.current !== key;
    const t = setTimeout(() => {
      lastQuery.current = key;
      if (changed) setPage(1);
      loadProducts(search, changed ? 1 : page, limit);
    }, changed && search ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, limit, loadProducts]);

  function goToPage(p: number) {
    setPage(p);
    loadProducts(search, p, limit);
    tableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function changeLimit(l: number) {
    setLimit(l);
    setPage(1);
    // loadProducts will fire via the limit effect
  }

  function openAddDrawer() {
    setDrawerMode('add');
    setForm({ ...EMPTY_FORM, category_id: categoryOptions[0]?.id || '' });
    setVariants([]);
    setErrors({});
    setCreatedResult(null);
    setDrawerOpen(true);
  }

  function openEditDrawer(product: Product) {
    setDrawerMode('edit');
    setEditingProduct(product);
    const existingPhotos: string[] = [];
    if (product.photo_url) existingPhotos.push(product.photo_url);
    if (product.files) product.files.forEach(f => { if (f.file_url && f.file_url !== product.photo_url) existingPhotos.push(f.file_url); });
    setEditForm({
      name: product.name,
      category_id: product.category_id,
      vendor_id: product.vendor_id || '',
      purchase_price: String(product.purchase_price),
      selling_price: String(product.selling_price),
      notes: product.notes || '',
      photo_url: product.photo_url || '',
      photo_urls: existingPhotos,
    });
    setEditVariants(
      (product.variants || []).map(v => {
        const variantPhotos: string[] = [];
        if (v.photo_url) variantPhotos.push(v.photo_url);
        if (v.files) v.files.forEach(f => { if (f.file_url && f.file_url !== v.photo_url) variantPhotos.push(f.file_url); });
        return {
          id: v.id,
          size_id: v.size_id,
          size_name: v.size_info?.name || '—',
          barcode: v.barcode,
          stock: v.stock,
          purchase_price: v.purchase_price != null ? String(v.purchase_price) : '',
          selling_price: v.selling_price != null ? String(v.selling_price) : '',
          useSharedPrice: v.purchase_price == null && v.selling_price == null,
          photo_urls: variantPhotos,
          useMainPhoto: variantPhotos.length === 0,
        };
      })
    );
    setEditErrors({});
    setDrawerOpen(true);
  }

  function closeDrawer() {
    setDrawerOpen(false);
    setEditingProduct(null);
    setCreatedResult(null);
    setEditVariants([]);
  }

  function updateEditVariant(sizeId: string, field: keyof EditVariant, value: string | boolean | number | string[]) {
    setEditVariants(vs => vs.map(v => v.size_id === sizeId ? { ...v, [field]: value } : v));
  }

  function toggleEditSize(sizeId: string, sizeName: string) {
    const exists = editVariants.find(v => v.size_id === sizeId);
    if (exists) {
      if (!exists.isNew) return;
      setEditVariants(vs => vs.filter(v => v.size_id !== sizeId));
    } else {
      setEditVariants(vs => [...vs, {
        id: '',
        size_id: sizeId,
        size_name: sizeName,
        barcode: '',
        stock: 0,
        purchase_price: '',
        selling_price: '',
        useSharedPrice: true,
        photo_urls: [],
        useMainPhoto: true,
        isNew: true,
      }]);
    }
  }

  function toggleSize(sizeId: string, sizeName: string) {
    const exists = variants.find(v => v.size_id === sizeId);
    if (exists) {
      setVariants(vs => vs.filter(v => v.size_id !== sizeId));
    } else {
      setVariants(vs => [...vs, { size_id: sizeId, size_name: sizeName, qty: '', purchase_price: '', selling_price: '', useSharedPrice: true, useMainPhoto: true, photo_urls: [] }]);
    }
  }

  function updateVariant(sizeId: string, field: keyof SizeVariant, value: string | boolean | string[]) {
    setVariants(vs => vs.map(v => v.size_id === sizeId ? { ...v, [field]: value } : v));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'Name is required';
    if (!form.purchase_price || isNaN(Number(form.purchase_price))) errs.purchase_price = 'Valid cost required';
    if (!form.selling_price || isNaN(Number(form.selling_price))) errs.selling_price = 'Valid price required';
    if (!form.category_id) errs.category_id = 'Category is required';
    if (!form.vendor_id) errs.vendor_id = 'Vendor is required';
    if (variants.length === 0) errs.variants = 'Add at least one size';
    if (Object.keys(errs).length) { setErrors(errs); return; }
    setErrors({});
    setSubmitting(true);
    try {
      const res = await api.post('/api/products', {
        name: form.name,
        category_id: form.category_id,
        vendor_id: form.vendor_id,
        purchase_price: Number(form.purchase_price),
        selling_price: Number(form.selling_price),
        notes: form.notes || undefined,
        photo_url: form.photo_url || undefined,
        photo_urls: form.photo_urls.length > 0 ? form.photo_urls : undefined,
        variants: variants.map(v => ({
          size_id: v.size_id,
          qty: Number(v.qty) || 0,
          purchase_price: v.useSharedPrice ? undefined : (Number(v.purchase_price) || undefined),
          selling_price: v.useSharedPrice ? undefined : (Number(v.selling_price) || undefined),
          photo_url: v.useMainPhoto ? undefined : (v.photo_urls[0] || undefined),
          photo_urls: v.useMainPhoto ? undefined : (v.photo_urls.length > 0 ? v.photo_urls : undefined),
        })),
      });
      if (res?.error) {
        showToast(res.error.message || 'Failed to add product', 'error');
        return;
      }
      const data = res?.success?.data;
      const createdVariants: CreatedVariant[] = data?.product?.variants ?? [];
      const sku: string = data?.sku ?? '';
      setCreatedResult({ name: form.name, sku, variants: createdVariants });
      setPage(1);
      loadProducts(search, 1);
    } catch {
      showToast('Failed to add product', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingProduct) return;
    const errs: Record<string, string> = {};
    if (!editForm.name.trim()) errs.name = 'Name is required';
    if (!editForm.category_id) errs.category_id = 'Category is required';
    if (!editForm.vendor_id) errs.vendor_id = 'Vendor is required';
    if (!editForm.purchase_price || isNaN(Number(editForm.purchase_price))) errs.purchase_price = 'Valid cost required';
    if (!editForm.selling_price || isNaN(Number(editForm.selling_price))) errs.selling_price = 'Valid price required';
    if (Object.keys(errs).length) { setEditErrors(errs); return; }
    setEditErrors({});
    setSubmitting(true);
    try {
      await api.put(`/api/products/${editingProduct.id}`, {
        name: editForm.name,
        category_id: editForm.category_id,
        vendor_id: editForm.vendor_id,
        purchase_price: Number(editForm.purchase_price),
        selling_price: Number(editForm.selling_price),
        notes: editForm.notes || undefined,
        photo_url: editForm.photo_url || undefined,
        photo_urls: editForm.photo_urls,
      });

      for (const ev of editVariants) {
        if (ev.isNew) continue;
        await api.put(`/api/products/variant/${ev.id}`, {
          purchase_price: ev.useSharedPrice ? null : (ev.purchase_price ? Number(ev.purchase_price) : null),
          selling_price: ev.useSharedPrice ? null : (ev.selling_price ? Number(ev.selling_price) : null),
          photo_url: ev.useMainPhoto ? null : (ev.photo_urls[0] || null),
          photo_urls: ev.useMainPhoto ? undefined : (ev.photo_urls.length > 0 ? ev.photo_urls : undefined),
        });
      }

      const newVariants = editVariants.filter(ev => ev.isNew);
      if (newVariants.length > 0) {
        await api.post('/api/products/add-variants', {
          product_id: editingProduct.id,
          variants: newVariants.map(ev => ({
            size_id: ev.size_id,
            qty: ev.stock || 0,
            purchase_price: ev.useSharedPrice ? undefined : (ev.purchase_price ? Number(ev.purchase_price) : undefined),
            selling_price: ev.useSharedPrice ? undefined : (ev.selling_price ? Number(ev.selling_price) : undefined),
            photo_url: ev.useMainPhoto ? undefined : (ev.photo_urls[0] || undefined),
            photo_urls: ev.useMainPhoto ? undefined : (ev.photo_urls.length > 0 ? ev.photo_urls : undefined),
          })),
        });
      }

      showToast('Product updated');
      closeDrawer();
      loadProducts(search, page);
    } catch {
      showToast('Failed to update product', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(product: Product) {
    const target = !product.is_active;
    setTogglingId(product.id);
    try {
      const res = await api.put(`/api/products/${product.id}`, { is_active: target });
      if (res?.error) { showToast(res.error.message || 'Failed to update status', 'error'); return; }
      showToast(target ? 'Product activated' : 'Product deactivated');
      setProducts(ps => ps.map(p => p.id === product.id ? { ...p, is_active: target } : p));
    } catch {
      showToast('Failed to update status', 'error');
    } finally {
      setTogglingId(null);
    }
  }

  async function handleToggleVariantActive(variant: ProductVariant, product: Product) {
    const target = !variant.is_active;
    setTogglingVariantId(variant.id);
    try {
      const res = await api.put(`/api/products/variant/${variant.id}`, { is_active: target });
      if (res?.error) { showToast(res.error.message || 'Failed to update status', 'error'); return; }
      showToast(target ? 'Variant activated' : 'Variant deactivated');
      setProducts(ps => ps.map(p => p.id === product.id
        ? { ...p, variants: (p.variants || []).map(v => v.id === variant.id ? { ...v, is_active: target } : v) }
        : p
      ));
    } catch {
      showToast('Failed to update variant status', 'error');
    } finally {
      setTogglingVariantId(null);
    }
  }

  function handleDeleteVariant(variantId: string, productId: string) {
    setConfirmTarget({ kind: 'variant', variantId, productId });
  }

  async function performDeleteVariant(variantId: string, productId: string) {
    setDeletingVariantId(variantId);
    try {
      const res = await api.delete(`/api/products/variant/${variantId}`);
      if (res?.error) { showToast(res.error.message || 'Failed to delete variant', 'error'); return; }
      showToast('Variant removed');
      setProducts(ps => ps.map(p => p.id === productId
        ? { ...p, variants: (p.variants || []).filter(v => v.id !== variantId) }
        : p
      ));
    } catch {
      showToast('Failed to delete variant', 'error');
    } finally {
      setDeletingVariantId(null);
    }
  }

  function handleDelete(id: string) {
    setConfirmTarget({ kind: 'product', id });
  }

  function runConfirmedDelete() {
    const t = confirmTarget;
    setConfirmTarget(null);
    if (!t) return;
    if (t.kind === 'variant') performDeleteVariant(t.variantId, t.productId);
    else performDelete(t.id);
  }

  async function performDelete(id: string) {
    try {
      await api.delete(`/api/products/${id}`);
      showToast('Product deleted');
      loadProducts(search, page);
    } catch {
      showToast('Failed to delete product', 'error');
    }
  }

  function updateVariantStock(variantId: string, newStock: number) {
    setProducts(prev => prev.map(p => ({
      ...p,
      variants: p.variants?.map(v => v.id === variantId ? { ...v, stock: newStock } : v),
    })));
  }

  async function handleAddStock(row: FlatRow) {
    const qty = Number(stockInputs[row.variant.id]);
    if (!qty || qty < 1) { showToast('Enter a valid quantity', 'error'); return; }
    try {
      const res = await api.put(`/api/products/variant/${row.variant.id}/stock`, {
        qty,
        unit_cost: row.effective_purchase_price,
        date: today(),
      });
      const newStock = res?.success?.data?.new_stock ?? (row.variant.stock + qty);
      showToast(`Added ${qty} units to ${row.product.name} (${row.size_name})`);
      setStockInputs(prev => ({ ...prev, [row.variant.id]: '' }));
      updateVariantStock(row.variant.id, newStock);
    } catch {
      showToast('Failed to add stock', 'error');
    }
  }

  async function handleReduceStock(row: FlatRow) {
    const qty = Number(stockInputs[row.variant.id]);
    if (!qty || qty < 1) { showToast('Enter a valid quantity', 'error'); return; }
    if (qty > row.variant.stock) { showToast(`Cannot reduce more than current stock (${row.variant.stock})`, 'error'); return; }
    try {
      const res = await api.put(`/api/products/variant/${row.variant.id}/reduce-stock`, { qty });
      if (res?.error) { showToast(res.error.message || 'Failed to reduce stock', 'error'); return; }
      const newStock = res?.success?.data?.new_stock ?? (row.variant.stock - qty);
      showToast(`Removed ${qty} units from ${row.product.name} (${row.size_name})`);
      setStockInputs(prev => ({ ...prev, [row.variant.id]: '' }));
      updateVariantStock(row.variant.id, newStock);
    } catch {
      showToast('Failed to reduce stock', 'error');
    }
  }

  const selectedSizeIds = variants.map(v => v.size_id);

  const activeFilterCount = [filterCategory, filterSizes.length > 0, filterPriceMin, filterPriceMax, filterStock, filterStatus].filter(Boolean).length;

  const filteredProducts = products.filter(p => {
    if (filterCategory && p.category_id !== filterCategory) return false;
    if (filterStatus === 'active' && !p.is_active) return false;
    if (filterStatus === 'inactive' && p.is_active) return false;
    const pvs = p.variants || [];
    if (filterSizes.length > 0) {
      const hasSome = pvs.some(v => filterSizes.includes(v.size_id));
      if (!hasSome) return false;
    }
    const priceMin = filterPriceMin ? Number(filterPriceMin) : null;
    const priceMax = filterPriceMax ? Number(filterPriceMax) : null;
    if (priceMin !== null && p.selling_price < priceMin) return false;
    if (priceMax !== null && p.selling_price > priceMax) return false;
    if (filterStock) {
      const totalStock = pvs.reduce((s, v) => s + v.stock, 0);
      if (filterStock === 'out_of_stock' && totalStock > 0) return false;
      if (filterStock === 'low_stock' && (totalStock === 0 || totalStock > 5)) return false;
      if (filterStock === 'in_stock' && totalStock === 0) return false;
    }
    return true;
  });

  function clearFilters() {
    setFilterCategory('');
    setFilterSizes([]);
    setFilterPriceMin('');
    setFilterPriceMax('');
    setFilterStock('');
    setFilterStatus('');
  }

  const panelFilterCount = [filterSizes.length > 0, filterPriceMin, filterPriceMax, filterStatus].filter(Boolean).length;
  const formId = drawerMode === 'add' ? 'product-add-form' : 'product-edit-form';

  const modalFooter = drawerMode === 'add' && createdResult ? (
    <>
      <Button variant="secondary" onClick={closeDrawer}>Done</Button>
      <Button
        icon={Plus}
        onClick={() => {
          setForm({ ...EMPTY_FORM, category_id: categoryOptions[0]?.id || '' });
          setVariants([]);
          setErrors({});
          setCreatedResult(null);
        }}
      >
        Add another product
      </Button>
    </>
  ) : (
    <>
      <Button variant="secondary" onClick={closeDrawer} disabled={submitting}>Cancel</Button>
      <Button type="submit" form={formId} loading={submitting} icon={drawerMode === 'add' ? Plus : undefined}>
        {drawerMode === 'add' ? (submitting ? 'Adding…' : 'Add product') : (submitting ? 'Saving…' : 'Save changes')}
      </Button>
    </>
  );

  return (
    <div>
      <PageHeader
        title="Products"
        subtitle="Catalogue, sizes and stock levels"
        meta={!initialLoading && total > 0 ? <Badge className="tabular-nums">{total}</Badge> : undefined}
        actions={
          <>
            <IconButton icon={RefreshCw} label="Refresh" variant="secondary" onClick={() => loadProducts(search, page)} />
            <Button icon={Plus} onClick={openAddDrawer}>Add product</Button>
          </>
        }
      />

      <PageBody>
        {/* ── Toolbar ─────────────────────────────────────────── */}
        <Card padding="sm">
          <div className="flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={search}
              onChange={setSearch}
              placeholder="Search name, SKU, barcode…"
              inputSize="sm"
              wrapperClassName="flex-1 min-w-[min(100%,15rem)]"
            />
            <Select
              compact
              className="w-full sm:w-44"
              value={filterCategory}
              onChange={setFilterCategory}
              placeholder="All categories"
              searchPlaceholder="Search categories…"
              options={[
                { value: '', label: 'All categories' },
                ...categoryOptions.map(c => ({ value: c.id, label: c.name })),
              ]}
            />
            <Select
              compact
              className="w-full sm:w-40"
              value={filterStock}
              onChange={v => setFilterStock(v as typeof filterStock)}
              searchable={false}
              options={[
                { value: '', label: 'Any stock' },
                { value: 'in_stock', label: 'In stock' },
                { value: 'low_stock', label: 'Low stock (1–5)' },
                { value: 'out_of_stock', label: 'Out of stock' },
              ]}
            />
            <Button
              variant={showFilters || panelFilterCount ? 'soft' : 'secondary'}
              size="sm"
              icon={SlidersHorizontal}
              className="h-9"
              onClick={() => setShowFilters(f => !f)}
              aria-expanded={showFilters}
            >
              More filters
              {panelFilterCount > 0 && (
                <span className="ml-0.5 min-w-5 h-5 px-1 rounded-full bg-primary text-white text-[11px] font-semibold tabular-nums inline-flex items-center justify-center tf-fade-in">
                  {panelFilterCount}
                </span>
              )}
            </Button>
            {activeFilterCount > 0 && (
              <Button variant="ghost" size="sm" icon={X} className="h-9 tf-fade-in" onClick={clearFilters}>Clear</Button>
            )}
          </div>

          {/* Extra filters — animated expand */}
          <div
            className={cn(
              'grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(.4,0,.2,1)]',
              showFilters ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
            )}
            inert={!showFilters}
          >
            <div className="overflow-hidden min-h-0">
              <div className="pt-4 mt-4 border-t border-line-soft">
                <FormGrid cols={3}>
                  <Field label="Sizes">
                    <MultiSelect
                      values={filterSizes}
                      onChange={setFilterSizes}
                      options={sizeOptions.map(s => ({ value: s.id, label: s.name }))}
                      placeholder="All sizes"
                      searchPlaceholder="Search sizes…"
                    />
                  </Field>
                  <Field label="Selling price">
                    <div className="flex items-center gap-2">
                      <Input
                        type="number" min="0" step="1" prefix="₹"
                        value={filterPriceMin}
                        onChange={e => setFilterPriceMin(cleanPrice(e.target.value))}
                        onKeyDown={onPriceKey}
                        placeholder="Min"
                        wrapperClassName="flex-1"
                        className="tabular-nums"
                      />
                      <span className="text-faint text-sm">–</span>
                      <Input
                        type="number" min="0" step="1" prefix="₹"
                        value={filterPriceMax}
                        onChange={e => setFilterPriceMax(cleanPrice(e.target.value))}
                        onKeyDown={onPriceKey}
                        placeholder="Max"
                        wrapperClassName="flex-1"
                        className="tabular-nums"
                      />
                    </div>
                  </Field>
                  <Field label="Status">
                    <Select
                      value={filterStatus}
                      onChange={v => setFilterStatus(v as typeof filterStatus)}
                      searchable={false}
                      options={[
                        { value: '', label: 'All' },
                        { value: 'active', label: 'Active' },
                        { value: 'inactive', label: 'Inactive' },
                      ]}
                    />
                  </Field>
                </FormGrid>
              </div>
            </div>
          </div>
        </Card>

        {/* ── Product table ───────────────────────────────────── */}
        <div ref={tableRef} className="scroll-mt-4">
          <Card padding="none" className="relative">
            <RefreshBar active={refreshing} />
            <CardHeader
              bordered
              title="All products"
              description={initialLoading ? 'Loading…' : (
                <>
                  <span className="tabular-nums">{filteredProducts.length}</span> on this page
                  {activeFilterCount > 0 ? <> · filtered from <span className="tabular-nums">{total}</span></> : null}
                  {' '}· <span className="tabular-nums font-medium text-ink-2">{total}</span> total
                </>
              )}
              actions={
                <div className="flex items-center gap-2 text-[13px] text-muted">
                  <span className="whitespace-nowrap">Rows</span>
                  <Select
                    compact
                    className="w-20"
                    value={String(limit)}
                    onChange={v => changeLimit(Number(v))}
                    options={PAGE_SIZE_OPTIONS.map(n => ({ value: String(n), label: String(n) }))}
                    searchable={false}
                  />
                </div>
              }
            />

            <div className={cn('transition-opacity duration-200', refreshing && 'opacity-60')}>
            {initialLoading ? (
              <div className="p-5"><SkeletonRows rows={6} rowClassName="h-14" /></div>
            ) : filteredProducts.length === 0 ? (
              <EmptyState
                icon={Package}
                title="No products found"
                description={search ? 'Try a different search term' : (activeFilterCount ? 'No products match these filters' : 'Add your first product to get started')}
                action={!search ? (
                  activeFilterCount ? (
                    <Button variant="secondary" icon={X} onClick={clearFilters}>Clear filters</Button>
                  ) : (
                    <Button icon={Plus} onClick={openAddDrawer}>Add product</Button>
                  )
                ) : undefined}
              />
            ) : (
              <TableWrap flush>
                <THead>
                  <Th className="w-10 pr-0"><span className="sr-only">Expand</span></Th>
                  <Th>Product</Th>
                  <Th>SKU</Th>
                  <Th>Vendor</Th>
                  <Th>Sizes</Th>
                  <Th align="center">Stock</Th>
                  <Th align="right">Price</Th>
                  <Th align="center">Active</Th>
                  <Th align="right">Actions</Th>
                </THead>
                <TBody>
                  {filteredProducts.map((p, idx) => {
                    const expanded = expandedIds.has(p.id);
                    const variantList = p.variants || [];
                    const totalStock = variantList.reduce((s, v) => s + v.stock, 0);
                    const categoryName = p.category_info?.name || '—';

                    return (
                      <Fragment key={p.id}>
                        {/* Product row */}
                        <Tr
                          onClick={() => toggleExpand(p.id)}
                          selected={expanded}
                          aria-expanded={expanded}
                          className={cn('tf-list-in', !p.is_active && 'bg-soft/60')}
                          style={{ animationDelay: `${Math.min(idx, 12) * 25}ms` }}
                        >
                          <Td className="pr-0">
                            <ChevronDown className={cn('w-4 h-4 text-faint transition-transform duration-200', !expanded && '-rotate-90')} />
                          </Td>
                          <Td>
                            <div className="flex items-center gap-3 min-w-48 max-w-72">
                              <Thumb src={p.photo_url} alt={p.name} dim={!p.is_active} />
                              <div className="min-w-0">
                                <p className={cn('font-semibold truncate', p.is_active ? 'text-ink' : 'text-faint')}>{p.name}</p>
                                <p className="text-xs text-muted truncate mt-0.5">{categoryName}</p>
                              </div>
                            </div>
                          </Td>
                          <Td>
                            <span className={cn('font-mono text-xs whitespace-nowrap', p.is_active ? 'text-ink-2' : 'text-faint')}>{p.sku}</span>
                          </Td>
                          <Td>
                            {p.vendor_info ? (
                              <div className={cn('min-w-28 max-w-48', !p.is_active && 'opacity-60')}>
                                <p className={cn('text-[13px] font-medium truncate', p.vendor_info.is_deleted ? 'text-faint line-through' : 'text-ink')}>
                                  {p.vendor_info.name}
                                </p>
                                <p className="text-[11px] text-muted font-mono truncate">
                                  {p.vendor_info.vendor_code}
                                  {p.vendor_info.is_deleted ? ' · deleted' : !p.vendor_info.is_active ? ' · inactive' : ''}
                                </p>
                              </div>
                            ) : <span className="text-faint">—</span>}
                          </Td>
                          <Td>
                            <div className="flex flex-wrap gap-1 max-w-48">
                              {variantList.length === 0 && <span className="text-faint">—</span>}
                              {variantList.map(v => (
                                <span key={v.id} className={cn('px-1.5 py-0.5 rounded-md text-[11px] font-medium', v.stock === 0 ? 'bg-danger-soft text-danger' : 'bg-subtle text-ink-2')}>
                                  {v.size_info?.name || '—'}
                                </span>
                              ))}
                            </div>
                          </Td>
                          <Td align="center"><StockPill stock={totalStock} /></Td>
                          <Td align="right" className={cn('font-semibold tabular-nums whitespace-nowrap', p.is_active ? 'text-ink' : 'text-faint')}>
                            {money(p.selling_price)}
                          </Td>
                          <Td align="center" onClick={e => e.stopPropagation()}>
                            <div className="inline-flex">
                              <BusySwitch
                                on={p.is_active}
                                busy={togglingId === p.id}
                                onClick={() => handleToggleActive(p)}
                                title={p.is_active ? 'Deactivate' : 'Activate'}
                              />
                            </div>
                          </Td>
                          <Td align="right" onClick={e => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-0.5">
                              <IconLink href={`/products/${p.id}`} label="View product" icon={Eye} />
                              <IconButton icon={Pencil} label="Edit product" size="sm" className="w-8 h-8" onClick={() => openEditDrawer(p)} />
                              <IconLink href={`/barcodes?product=${p.id}`} label="Print barcodes" icon={Printer} />
                              <IconButton icon={Trash2} label="Delete product" variant="danger" size="sm" className="w-8 h-8" onClick={() => handleDelete(p.id)} />
                            </div>
                          </Td>
                        </Tr>

                        {/* Variant sub-rows (animated expand) */}
                        {variantList.map(v => {
                          const vActive = p.is_active && v.is_active;
                          const effectivePrice = v.selling_price ?? p.selling_price;
                          const effectiveCost = v.purchase_price ?? p.purchase_price;
                          const fRow: FlatRow = {
                            product: p,
                            variant: v,
                            size_name: v.size_info?.name || '—',
                            category_name: categoryName,
                            effective_purchase_price: effectiveCost,
                            effective_selling_price: effectivePrice,
                          };
                          return (
                            <tr
                              key={v.id}
                              inert={!expanded}
                              aria-hidden={!expanded}
                              className={cn('bg-soft transition-colors', expanded ? 'hover:bg-subtle/70' : 'border-transparent', !vActive && 'text-faint')}
                            >
                              <CollapseCell open={expanded} className="pr-0">
                                <div className="w-3 h-4 ml-1.5 border-l-2 border-b-2 border-line-strong rounded-bl" />
                              </CollapseCell>
                              <CollapseCell open={expanded}>
                                <div className={cn('flex items-center gap-2.5', !vActive && 'opacity-60')}>
                                  <Thumb src={v.photo_url || p.photo_url} size="sm" />
                                  <Badge tone="primary">{v.size_info?.name || '—'}</Badge>
                                </div>
                              </CollapseCell>
                              <CollapseCell open={expanded} colSpan={3}>
                                <span className={cn('inline-flex items-center gap-1.5 font-mono text-xs text-muted whitespace-nowrap', !vActive && 'opacity-60')}>
                                  <ScanBarcode className="w-3.5 h-3.5 text-faint" />
                                  {v.barcode}
                                </span>
                              </CollapseCell>
                              <CollapseCell open={expanded} align="center">
                                <StockPill stock={v.stock} />
                              </CollapseCell>
                              <CollapseCell open={expanded} align="right" className="font-medium text-ink tabular-nums whitespace-nowrap">
                                {money(effectivePrice)}
                              </CollapseCell>
                              <CollapseCell open={expanded} align="center">
                                <div className="inline-flex">
                                  <BusySwitch
                                    on={v.is_active}
                                    busy={togglingVariantId === v.id}
                                    onClick={() => handleToggleVariantActive(v, p)}
                                    title={v.is_active ? 'Deactivate variant' : 'Activate variant'}
                                  />
                                </div>
                              </CollapseCell>
                              <CollapseCell open={expanded} align="right">
                                <div className="inline-flex items-center gap-1">
                                  <div className="inline-flex items-center rounded-lg border border-line bg-surface overflow-hidden">
                                    <button
                                      type="button"
                                      onClick={() => handleReduceStock(fRow)}
                                      disabled={!vActive || v.stock === 0}
                                      title="Reduce stock"
                                      aria-label="Reduce stock"
                                      className="w-7 h-7 flex items-center justify-center text-danger hover:bg-danger-soft disabled:opacity-40 disabled:pointer-events-none"
                                    >
                                      <Minus className="w-3.5 h-3.5" />
                                    </button>
                                    <input
                                      type="number" min="1"
                                      value={stockInputs[v.id] || ''}
                                      onChange={e => setStockInputs(s => ({ ...s, [v.id]: e.target.value }))}
                                      placeholder="Qty"
                                      aria-label="Quantity"
                                      disabled={!vActive}
                                      className="w-12 h-7 text-center text-xs tabular-nums text-ink bg-transparent border-x border-line focus:outline-none focus:bg-primary-soft placeholder:text-faint disabled:opacity-50"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => handleAddStock(fRow)}
                                      disabled={!vActive}
                                      title="Add stock"
                                      aria-label="Add stock"
                                      className="w-7 h-7 flex items-center justify-center text-primary hover:bg-primary-soft disabled:opacity-40 disabled:pointer-events-none"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <IconButton
                                    icon={deletingVariantId === v.id ? Loader2Icon : Trash2}
                                    label="Remove variant (soft delete)"
                                    variant="danger"
                                    size="sm"
                                    className={cn('w-8 h-8', deletingVariantId === v.id && '[&>svg]:animate-spin')}
                                    onClick={() => handleDeleteVariant(v.id, p.id)}
                                    disabled={deletingVariantId === v.id}
                                  />
                                </div>
                              </CollapseCell>
                            </tr>
                          );
                        })}
                      </Fragment>
                    );
                  })}
                </TBody>
              </TableWrap>
            )}
            </div>

            {!initialLoading && total > 0 && (
              <div className="px-5 py-3.5 border-t border-line-soft flex items-center justify-between flex-wrap gap-3 text-[13px]">
                <span className="text-muted">
                  Showing <span className="font-semibold text-ink tabular-nums">{Math.min((page - 1) * limit + 1, total)}–{Math.min(page * limit, total)}</span>
                  {' '}of <span className="font-semibold text-ink tabular-nums">{total}</span>
                </span>
                <Pagination page={page} totalPages={totalPages} onChange={goToPage} />
              </div>
            )}
          </Card>
        </div>
      </PageBody>

      {/* ── Add / edit product ──────────────────────────────── */}
      <Modal
        open={drawerOpen}
        onClose={closeDrawer}
        title={drawerMode === 'add' ? (createdResult ? 'Product added' : 'Add product') : `Edit ${editingProduct?.name ?? 'product'}`}
        description={drawerMode === 'add'
          ? (createdResult ? 'Barcodes were generated for every size' : 'Barcodes are generated automatically for each size')
          : 'Update details, prices, photos and sizes'}
        icon={drawerMode === 'add' ? (createdResult ? CheckCircle2 : Package) : Pencil}
        size="4xl"
        disableBackdropClose
        footer={modalFooter}
      >
        {drawerMode === 'add' && createdResult && (
          <div className="space-y-5 tf-pop-in">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-success-soft border border-success-line">
              <span className="w-10 h-10 rounded-xl bg-surface text-success flex items-center justify-center shrink-0 shadow-card">
                <CheckCircle2 className="w-5 h-5" />
              </span>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-ink truncate">{createdResult.name}</p>
                <p className="text-xs text-muted mt-0.5">SKU <span className="font-mono text-ink-2">{createdResult.sku}</span></p>
              </div>
              <ButtonLink href={`/barcodes?sku=${createdResult.sku}`} variant="secondary" size="sm" icon={Printer}>Print all</ButtonLink>
            </div>

            <FormSection title="Barcodes per size">
              <TableWrap>
                <THead>
                  <Th>Size</Th>
                  <Th>Barcode</Th>
                  <Th align="center">Stock</Th>
                  <Th align="right"><span className="sr-only">Print</span></Th>
                </THead>
                <TBody>
                  {createdResult.variants.map(cv => (
                    <Tr key={cv.id}>
                      <Td><Badge tone="primary">{cv.size}</Badge></Td>
                      <Td><span className="font-mono text-[13px] text-ink tracking-wide">{cv.barcode}</span></Td>
                      <Td align="center"><StockPill stock={cv.stock} /></Td>
                      <Td align="right" className="py-1.5">
                        <IconLink href={`/barcodes?product=${cv.id}`} label={`Print barcode for ${cv.size}`} icon={Printer} />
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </TableWrap>
            </FormSection>
          </div>
        )}

        {drawerMode === 'add' && !createdResult && (
          <form id="product-add-form" onSubmit={handleSubmit} className="space-y-7">
            <FormSection title="Details">
              <FormGrid cols={3}>
                <Field label="Product name" required error={errors.name} className="sm:col-span-2 lg:col-span-3">
                  <Input
                    value={form.name}
                    onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                    placeholder="e.g. Banarasi Silk Saree"
                    invalid={!!errors.name}
                  />
                </Field>
                <Field label="Category" required error={errors.category_id} className="sm:col-span-2 lg:col-span-1">
                  <Select
                    value={form.category_id}
                    onChange={v => setForm(f => ({ ...f, category_id: v }))}
                    placeholder="Select category"
                    searchPlaceholder="Search categories…"
                    options={categoryOptions.map(c => ({ value: c.id, label: c.name }))}
                  />
                </Field>
                <Field label="Vendor" required error={errors.vendor_id} className="sm:col-span-2 lg:col-span-1">
                  <Select
                    value={form.vendor_id}
                    onChange={v => { setForm(f => ({ ...f, vendor_id: v })); setErrors(e => ({ ...e, vendor_id: '' })); }}
                    placeholder={vendorOptions.length ? 'Select vendor' : 'No active vendors'}
                    searchPlaceholder="Search name, code or mobile…"
                    options={vendorSelectOptions(vendorOptions)}
                  />
                </Field>
                <Field label="Purchase price" required error={errors.purchase_price}>
                  <Input
                    type="number" min="0" step="0.01" prefix="₹"
                    value={form.purchase_price}
                    onKeyDown={onPriceKey}
                    onChange={e => setForm(f => ({ ...f, purchase_price: cleanPrice(e.target.value) }))}
                    placeholder="0.00"
                    invalid={!!errors.purchase_price}
                    className="tabular-nums"
                  />
                </Field>
                <Field label="Selling price" required error={errors.selling_price}>
                  <Input
                    type="number" min="0" step="0.01" prefix="₹"
                    value={form.selling_price}
                    onKeyDown={onPriceKey}
                    onChange={e => setForm(f => ({ ...f, selling_price: cleanPrice(e.target.value) }))}
                    placeholder="0.00"
                    invalid={!!errors.selling_price}
                    className="tabular-nums"
                  />
                </Field>
              </FormGrid>
              <Field label="Notes">
                <Textarea
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="Optional notes…"
                  rows={2}
                />
              </Field>
            </FormSection>

            <FormSection title="Photos" description="The first photo is used as the main image">
              <ImageUpload
                label=""
                value=""
                existingUrls={form.photo_urls}
                onRemoveExisting={url => setForm(f => ({
                  ...f,
                  photo_urls: f.photo_urls.filter(u => u !== url),
                  photo_url: f.photo_url === url ? (f.photo_urls.filter(u => u !== url)[0] || '') : f.photo_url,
                }))}
                onChange={url => setForm(f => ({
                  ...f,
                  photo_url: f.photo_url || url,
                  photo_urls: [...f.photo_urls, url],
                }))}
                multiple
                onMultipleChange={urls => setForm(f => ({
                  ...f,
                  photo_url: f.photo_url || urls[0] || '',
                  photo_urls: [...f.photo_urls, ...urls],
                }))}
                folder="products"
              />
            </FormSection>

            <FormSection
              title={
                <span className="inline-flex items-center gap-2">
                  Sizes &amp; opening stock <span className="text-danger">*</span>
                  {variants.length > 0 && <Badge tone="primary" className="tabular-nums tf-fade-in">{variants.length} selected</Badge>}
                </span>
              }
              description="Tap the sizes this product comes in"
            >
              <Field error={errors.variants}>
                <div className="flex flex-wrap gap-2">
                  {sizeOptions.map(s => (
                    <Chip key={s.id} active={selectedSizeIds.includes(s.id)} onClick={() => toggleSize(s.id, s.name)}>
                      {s.name}
                    </Chip>
                  ))}
                </div>
              </Field>

              {variants.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {variants.map(v => (
                    <div key={v.size_id} className="rounded-xl border border-line bg-surface p-4 shadow-card tf-pop-in">
                      <div className="flex items-center gap-3">
                        <Badge tone="primary" size="md" className="min-w-12 justify-center">{v.size_name}</Badge>
                        <span className="flex items-center gap-1 text-xs text-faint">
                          <ScanBarcode className="w-3.5 h-3.5" /> Barcode auto
                        </span>
                        <IconButton
                          icon={X}
                          label={`Remove ${v.size_name}`}
                          variant="danger"
                          size="sm"
                          className="ml-auto"
                          onClick={() => toggleSize(v.size_id, v.size_name)}
                        />
                      </div>
                      <Field label="Opening quantity" className="mt-3 max-w-40">
                        <Input
                          inputSize="sm" type="number" min="0"
                          value={v.qty}
                          onChange={e => updateVariant(v.size_id, 'qty', e.target.value)}
                          placeholder="0"
                          className="tabular-nums"
                        />
                      </Field>
                      <VariantOverrides
                        useSharedPrice={v.useSharedPrice}
                        sellingPrice={v.selling_price}
                        purchasePrice={v.purchase_price}
                        mainSelling={form.selling_price}
                        mainPurchase={form.purchase_price}
                        onShared={val => updateVariant(v.size_id, 'useSharedPrice', val)}
                        onSelling={val => updateVariant(v.size_id, 'selling_price', val)}
                        onPurchase={val => updateVariant(v.size_id, 'purchase_price', val)}
                        useMainPhoto={v.useMainPhoto}
                        photoUrls={v.photo_urls}
                        onMainPhoto={val => updateVariant(v.size_id, 'useMainPhoto', val)}
                        onRemovePhoto={url => updateVariant(v.size_id, 'photo_urls', v.photo_urls.filter(u => u !== url))}
                        onAddPhotos={urls => updateVariant(v.size_id, 'photo_urls', [...v.photo_urls, ...urls])}
                      />
                    </div>
                  ))}
                </div>
              )}
            </FormSection>
          </form>
        )}

        {drawerMode === 'edit' && editingProduct && (
          <form id="product-edit-form" onSubmit={handleEditSubmit} className="space-y-7">
            <FormSection title="Details">
              <div className="flex items-center gap-2 text-[13px] text-muted">
                SKU <span className="font-mono text-ink-2 bg-subtle px-2 py-0.5 rounded-md">{editingProduct.sku}</span>
              </div>
              <FormGrid cols={3}>
                <Field label="Product name" required error={editErrors.name} className="sm:col-span-2 lg:col-span-3">
                  <Input
                    value={editForm.name}
                    onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))}
                    invalid={!!editErrors.name}
                  />
                </Field>
                <Field label="Category" required error={editErrors.category_id} className="sm:col-span-2 lg:col-span-1">
                  <Select
                    value={editForm.category_id}
                    onChange={v => setEditForm(f => ({ ...f, category_id: v }))}
                    placeholder="Select category"
                    searchPlaceholder="Search categories…"
                    options={categoryOptions.map(c => ({ value: c.id, label: c.name }))}
                  />
                </Field>
                <Field
                  label="Vendor"
                  required
                  error={editErrors.vendor_id}
                  className="sm:col-span-2 lg:col-span-1"
                  hint={editingProduct?.vendor_info && (!editingProduct.vendor_info.is_active || editingProduct.vendor_info.is_deleted) && editForm.vendor_id === editingProduct.vendor_id
                    ? 'Current vendor is inactive or deleted. Pick another to change it.'
                    : undefined}
                >
                  <Select
                    value={editForm.vendor_id}
                    onChange={v => { setEditForm(f => ({ ...f, vendor_id: v })); setEditErrors(e => ({ ...e, vendor_id: '' })); }}
                    placeholder={vendorOptions.length ? 'Select vendor' : 'No active vendors'}
                    searchPlaceholder="Search name, code or mobile…"
                    options={vendorSelectOptions(vendorOptions, editingProduct?.vendor_info)}
                  />
                </Field>
                <Field label="Purchase price" required error={editErrors.purchase_price}>
                  <Input
                    type="number" min="0" step="0.01" prefix="₹"
                    value={editForm.purchase_price}
                    onKeyDown={onPriceKey}
                    onChange={e => setEditForm(f => ({ ...f, purchase_price: cleanPrice(e.target.value) }))}
                    invalid={!!editErrors.purchase_price}
                    className="tabular-nums"
                  />
                </Field>
                <Field label="Selling price" required error={editErrors.selling_price}>
                  <Input
                    type="number" min="0" step="0.01" prefix="₹"
                    value={editForm.selling_price}
                    onKeyDown={onPriceKey}
                    onChange={e => setEditForm(f => ({ ...f, selling_price: cleanPrice(e.target.value) }))}
                    invalid={!!editErrors.selling_price}
                    className="tabular-nums"
                  />
                </Field>
              </FormGrid>
              <Field label="Notes">
                <Textarea
                  value={editForm.notes}
                  onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))}
                  rows={2}
                />
              </Field>
            </FormSection>

            <FormSection title="Photos" description="The first photo is used as the main image">
              <ImageUpload
                label=""
                value=""
                existingUrls={editForm.photo_urls}
                onRemoveExisting={url => setEditForm(f => ({
                  ...f,
                  photo_urls: f.photo_urls.filter(u => u !== url),
                  photo_url: f.photo_url === url ? (f.photo_urls.filter(u => u !== url)[0] || '') : f.photo_url,
                }))}
                onChange={url => setEditForm(f => ({
                  ...f,
                  photo_url: f.photo_url || url,
                  photo_urls: [...f.photo_urls, url],
                }))}
                multiple
                onMultipleChange={urls => setEditForm(f => ({
                  ...f,
                  photo_url: f.photo_url || urls[0] || '',
                  photo_urls: [...f.photo_urls, ...urls],
                }))}
                folder="products"
              />
            </FormSection>

            <FormSection
              title={
                <span className="inline-flex items-center gap-2">
                  Sizes &amp; variants
                  {editVariants.length > 0 && <Badge tone="primary" className="tabular-nums">{editVariants.length} size{editVariants.length > 1 ? 's' : ''}</Badge>}
                </span>
              }
              description="Existing sizes are locked; tap another size to add it"
            >
              <div className="flex flex-wrap gap-2">
                {sizeOptions.map(s => {
                  const exists = editVariants.find(ev => ev.size_id === s.id);
                  const isExisting = exists && !exists.isNew;
                  return (
                    <span key={s.id} title={isExisting ? `${s.name} already exists` : undefined}>
                      <Chip
                        active={!!exists}
                        onClick={() => { if (!isExisting) toggleEditSize(s.id, s.name); }}
                        className={isExisting ? 'cursor-default active:scale-100' : undefined}
                      >
                        {s.name}
                      </Chip>
                    </span>
                  );
                })}
              </div>

              {editVariants.length > 0 && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {editVariants.map(ev => (
                    <div key={ev.size_id} className={cn('rounded-xl border bg-surface p-4 shadow-card tf-pop-in', ev.isNew ? 'border-primary-line' : 'border-line')}>
                      <div className="flex items-center gap-3 flex-wrap">
                        <Badge tone="primary" size="md" className="min-w-12 justify-center">{ev.size_name}</Badge>
                        {ev.isNew ? (
                          <span className="flex items-center gap-1 text-xs text-faint">
                            <ScanBarcode className="w-3.5 h-3.5" /> New · barcode auto
                          </span>
                        ) : (
                          <>
                            <span className="flex items-center gap-1 font-mono text-xs text-muted">
                              <ScanBarcode className="w-3.5 h-3.5 text-faint" /> {ev.barcode}
                            </span>
                            <StockPill stock={ev.stock} />
                          </>
                        )}
                        {ev.isNew && (
                          <IconButton
                            icon={X}
                            label={`Remove ${ev.size_name}`}
                            variant="danger"
                            size="sm"
                            className="ml-auto"
                            onClick={() => toggleEditSize(ev.size_id, ev.size_name)}
                          />
                        )}
                      </div>
                      {ev.isNew && (
                        <Field label="Opening quantity" className="mt-3 max-w-40">
                          <Input
                            inputSize="sm" type="number" min="0"
                            value={ev.stock || ''}
                            onChange={e => updateEditVariant(ev.size_id, 'stock', Number(e.target.value) || 0)}
                            placeholder="0"
                            className="tabular-nums"
                          />
                        </Field>
                      )}
                      <VariantOverrides
                        useSharedPrice={ev.useSharedPrice}
                        sellingPrice={ev.selling_price}
                        purchasePrice={ev.purchase_price}
                        mainSelling={editForm.selling_price}
                        mainPurchase={editForm.purchase_price}
                        onShared={val => updateEditVariant(ev.size_id, 'useSharedPrice', val)}
                        onSelling={val => updateEditVariant(ev.size_id, 'selling_price', val)}
                        onPurchase={val => updateEditVariant(ev.size_id, 'purchase_price', val)}
                        useMainPhoto={ev.useMainPhoto}
                        photoUrls={ev.photo_urls}
                        onMainPhoto={val => updateEditVariant(ev.size_id, 'useMainPhoto', val)}
                        onRemovePhoto={url => updateEditVariant(ev.size_id, 'photo_urls', ev.photo_urls.filter(u => u !== url))}
                        onAddPhotos={urls => updateEditVariant(ev.size_id, 'photo_urls', [...ev.photo_urls, ...urls])}
                      />
                    </div>
                  ))}
                </div>
              )}
            </FormSection>
          </form>
        )}
      </Modal>

      {/* ── Delete confirmations ────────────────────────────── */}
      <ConfirmDialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={runConfirmedDelete}
        title={confirmTarget?.kind === 'variant' ? 'Remove this variant?' : 'Delete this product?'}
        message={confirmTarget?.kind === 'variant'
          ? 'It will be hidden from all lists.'
          : 'The product and all its size variants will be deleted.'}
        confirmLabel={confirmTarget?.kind === 'variant' ? 'Remove variant' : 'Delete product'}
      />
    </div>
  );
}

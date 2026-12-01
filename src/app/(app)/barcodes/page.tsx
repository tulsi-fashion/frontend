'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { Printer, Search, X, ChevronDown, Tag, Package, CheckCheck, Barcode, QrCode, Minus, Plus, Loader2 } from 'lucide-react';
import { api } from '../../../lib/api';
import { Product } from '../../../types';
import {
  Button, IconButton, Card, CardHeader, CardFooter, Segmented, Chip, EmptyState, Spinner, Badge,
  PageHeader, PageBody, labelClass, showToast,
} from '../../../components/ui';
import { cn } from '../../../lib/utils';


interface BarcodeVariant {
  id: string; product_id: string; barcode: string; size: string;
  selling_price: number; stock: number; photo_url?: string;
}
interface LabelItem { variant: BarcodeVariant; productName: string; sku: string; }
interface ProductGroup {
  baseSku: string; name: string; category: string;
  variants: BarcodeVariant[]; photo_url?: string;
}

/* ── Label sticker ───────────────────────────────────────────── */
function BarcodeLabel({ item, shopName }: { item: LabelItem; shopName: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!svgRef.current || !item.variant.barcode) return;
    import('jsbarcode').then(({ default: JsBarcode }) => {
      try {
        JsBarcode(svgRef.current, item.variant.barcode, {
          format: 'CODE128', width: 1.6, height: 40,
          displayValue: true, fontSize: 9, margin: 3,
        });
      } catch { /* silent */ }
    });
  }, [item.variant.barcode]);

  return (
    <div className="border border-dashed border-gray-300 rounded-lg p-2 text-center bg-white break-inside-avoid" style={{ width: 156 }}>
      <p className="font-black text-[11px] text-gray-900 leading-snug">{shopName}</p>
      <p className="text-[9px] text-gray-400 font-mono truncate">{item.sku}</p>
      <p className="text-[10px] font-bold text-gray-600">SIZE: {item.variant.size}</p>
      <p className="text-[15px] font-black text-gray-900">₹{item.variant.selling_price}</p>
      <svg ref={svgRef} className="w-full" />
    </div>
  );
}

/* ── QR (2D) sticker ─────────────────────────────────────────── */
function QrLabel({ item, shopName }: { item: LabelItem; shopName: string }) {
  const [svg, setSvg] = useState('');
  useEffect(() => {
    if (!item.variant.barcode) return;
    let cancelled = false;
    // Encode the same value as the 1D barcode so scanners resolve the same product.
    import('qrcode').then(({ default: QRCode }) =>
      QRCode.toString(item.variant.barcode, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' })
    ).then(markup => { if (!cancelled) setSvg(markup); }).catch(() => { /* silent */ });
    return () => { cancelled = true; };
  }, [item.variant.barcode]);

  return (
    <div className="border border-dashed border-gray-300 rounded-lg p-2 text-center bg-white break-inside-avoid" style={{ width: 156 }}>
      <p className="font-black text-[11px] text-gray-900 leading-snug">{shopName}</p>
      <p className="text-[9px] text-gray-400 font-mono truncate">{item.sku}</p>
      <div className="flex items-center gap-2 mt-1 text-left">
        <div className="w-17 h-17 shrink-0 [&>svg]:w-full [&>svg]:h-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <div className="min-w-0">
          <p className="text-[10px] font-bold text-gray-600">SIZE: {item.variant.size}</p>
          <p className="text-[15px] font-black text-gray-900 leading-tight">₹{item.variant.selling_price}</p>
        </div>
      </div>
      <p className="text-[9px] font-mono text-gray-700 mt-1 truncate">{item.variant.barcode}</p>
    </div>
  );
}

type LabelType = 'barcode' | 'qr';
const LABEL_TABS: { key: LabelType; label: string; hint: string; Icon: typeof Barcode }[] = [
  { key: 'barcode', label: 'Barcode', hint: '1D', Icon: Barcode },
  { key: 'qr', label: 'QR Code', hint: '2D', Icon: QrCode },
];

function Label({ type, item, shopName }: { type: LabelType; item: LabelItem; shopName: string }) {
  return type === 'qr' ? <QrLabel item={item} shopName={shopName} /> : <BarcodeLabel item={item} shopName={shopName} />;
}

const SHOP_NAME = 'Tulshi Fashion';
const LIMIT = 20;

function buildGroups(products: Product[]): ProductGroup[] {
  const map = new Map<string, ProductGroup>();
  for (const p of products) {
    if (!map.has(p.sku)) map.set(p.sku, { baseSku: p.sku, name: p.name, category: p.category_info?.name || '', variants: [], photo_url: p.photo_url || undefined });
    const g = map.get(p.sku)!;
    for (const v of p.variants || []) {
      if (!g.variants.find(ev => ev.id === v.id))
        g.variants.push({ id: v.id, product_id: p.id, barcode: v.barcode, size: v.size_info?.name || '—', selling_price: v.selling_price ?? p.selling_price, stock: v.stock, photo_url: p.photo_url || undefined });
    }
  }
  return Array.from(map.values());
}
function mergeGroups(existing: ProductGroup[], products: Product[]): ProductGroup[] {
  const map = new Map<string, ProductGroup>(existing.map(g => [g.baseSku, { ...g, variants: [...g.variants] }]));
  for (const ng of buildGroups(products)) {
    if (!map.has(ng.baseSku)) { map.set(ng.baseSku, ng); }
    else { const eg = map.get(ng.baseSku)!; for (const v of ng.variants) if (!eg.variants.find(ev => ev.id === v.id)) eg.variants.push(v); }
  }
  return Array.from(map.values());
}

export default function BarcodesPage() {
  const searchParams = useSearchParams();
  const [groups, setGroups] = useState<ProductGroup[]>([]);
  const [selectedGroup, setSelectedGroup] = useState<ProductGroup | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loadingInitial, setLoadingInitial] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [labels, setLabels] = useState<LabelItem[]>([]);
  const [labelType, setLabelType] = useState<LabelType>('barcode');

  const dropdownRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const activeSearchRef = useRef('');

  const fetchProducts = useCallback(async (term: string, pageNum: number, reset = false) => {
    activeSearchRef.current = term;
    if (pageNum === 1) setLoadingInitial(true); else setLoadingMore(true);
    try {
      const res = await api.get(`/api/products?search=${encodeURIComponent(term)}&page=${pageNum}&limit=${LIMIT}`);
      if (activeSearchRef.current !== term) return;
      if (res?.error) { showToast(res.error.message || 'Failed', 'error'); return; }
      const data = res?.success?.data;
      setGroups(prev => reset ? mergeGroups([], data?.products || []) : mergeGroups(prev, data?.products || []));
      setHasMore(pageNum < (data?.totalPages || 1));
      setCurrentPage(pageNum);
    } catch { showToast('Failed to load products', 'error'); }
    finally { setLoadingInitial(false); setLoadingMore(false); }
  }, []);

  useEffect(() => { fetchProducts('', 1, true); }, [fetchProducts]);

  const handleSearch = (value: string) => {
    setSearchTerm(value);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setGroups([]); fetchProducts(value, 1, true); }, 300);
  };

  const handleListScroll = useCallback(() => {
    if (!listRef.current || loadingMore || !hasMore) return;
    const { scrollTop, scrollHeight, clientHeight } = listRef.current;
    if (scrollTop + clientHeight >= scrollHeight - 60) fetchProducts(searchTerm, currentPage + 1);
  }, [loadingMore, hasMore, fetchProducts, searchTerm, currentPage]);

  useEffect(() => {
    const fn = (e: MouseEvent) => { if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setIsOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  useEffect(() => {
    const productId = searchParams.get('product');
    if (!productId || !groups.length) return;
    for (const g of groups) { if (g.variants.find(v => v.product_id === productId)) { selectGroup(g); break; } }
  }, [searchParams, groups]);

  function selectGroup(g: ProductGroup) {
    setSelectedGroup(g); setSearchTerm(g.name); setIsOpen(false);
    setSelectedIds(new Set()); setQtyMap({}); setLabels([]);
  }
  function clearAll() {
    setSelectedGroup(null); setSearchTerm(''); setSelectedIds(new Set());
    setQtyMap({}); setLabels([]); setGroups([]); fetchProducts('', 1, true);
  }
  function toggleVariant(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
        if (!qtyMap[id]) {
          const v = selectedGroup?.variants.find(x => x.id === id);
          const def = Math.max(1, v?.stock ?? 1);
          setQtyMap(q => ({ ...q, [id]: def }));
        }
      }
      return next;
    });
    setLabels([]);
  }
  function setQty(id: string, val: number) {
    setQtyMap(q => ({ ...q, [id]: Math.min(999, Math.max(1, isNaN(val) ? 1 : val)) }));
    setLabels([]);
  }

  function generate() {
    if (!selectedGroup || !selectedIds.size) { showToast('Select at least one size', 'error'); return; }
    const result: LabelItem[] = [];
    for (const v of selectedGroup.variants) {
      if (!selectedIds.has(v.id)) continue;
      const qty = qtyMap[v.id] ?? 1;
      for (let i = 0; i < qty; i++) result.push({ variant: v, productName: selectedGroup.name, sku: selectedGroup.baseSku });
    }
    setLabels(result);
    showToast(`${result.length} label${result.length !== 1 ? 's' : ''} ready`);
  }

  const totalLabels = [...selectedIds].reduce((s, id) => s + (qtyMap[id] ?? 1), 0);
  const selectedVariants = selectedGroup?.variants.filter(v => selectedIds.has(v.id)) || [];

  // keep the product dropdown mounted briefly after closing so it can animate out
  const [dropMounted, setDropMounted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setDropMounted(isOpen), isOpen ? 0 : 160);
    return () => clearTimeout(t);
  }, [isOpen]);

  return (
    <div>
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #print-area, #print-area * { visibility: visible !important; }
          #print-area { display: flex !important; flex-wrap: wrap; gap: 6px; padding: 10px;
            position: absolute; left: 0; top: 0; width: 100%; }
        }
        #print-area { display: none; }
        input[type=number]::-webkit-inner-spin-button,
        input[type=number]::-webkit-outer-spin-button { -webkit-appearance: none; }
      `}</style>

      <PageHeader
        title="Barcode labels"
        subtitle="Generate and print price stickers for your products"
        actions={labels.length > 0 ? (
          <Button icon={Printer} onClick={() => window.print()} className="tf-fade-in">
            Print all ({labels.length})
          </Button>
        ) : undefined}
      />

      <PageBody>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] gap-5 items-start">

          {/* ── Setup ─────────────────────────────────────────────── */}
          <Card padding="none" className="lg:sticky lg:top-4">
            <div className="p-5 space-y-5">
              {/* Label type */}
              <div>
                <p className={labelClass}>Label type</p>
                <Segmented<LabelType>
                  block
                  value={labelType}
                  onChange={setLabelType}
                  options={LABEL_TABS.map(({ key, label, hint, Icon }) => ({
                    value: key,
                    icon: Icon,
                    label: <>{label}<span className="text-[10px] font-medium text-faint">{hint}</span></>,
                  }))}
                />
              </div>

              {/* Product picker */}
              <div>
                <p className={labelClass}>Product</p>
                <div className="relative" ref={dropdownRef}>
                  <div
                    onClick={() => setIsOpen(true)}
                    className={cn(
                      'flex items-center gap-2 h-10 px-3 rounded-lg border bg-surface cursor-text transition-all duration-150',
                      isOpen ? 'border-primary ring-[3px] ring-primary/15' : 'border-line hover:border-line-strong',
                    )}
                  >
                    <Search className="w-4 h-4 text-faint shrink-0" />
                    <input
                      type="text" placeholder="Search product…"
                      value={searchTerm} onChange={e => handleSearch(e.target.value)} onFocus={() => setIsOpen(true)}
                      className="flex-1 min-w-0 text-sm text-ink bg-transparent outline-none placeholder:text-faint"
                    />
                    {(selectedGroup || searchTerm) ? (
                      <button
                        type="button"
                        aria-label="Clear"
                        onClick={e => { e.stopPropagation(); clearAll(); }}
                        className="p-1 rounded-md text-faint hover:text-ink hover:bg-subtle transition-colors tf-fade-in"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : <ChevronDown className={cn('w-4 h-4 text-faint transition-transform duration-200', isOpen && 'rotate-180 text-primary')} />}
                  </div>

                  {(isOpen || dropMounted) && (
                    <div className={cn(
                      'absolute z-50 w-full mt-1.5 bg-surface border border-line rounded-xl shadow-pop overflow-hidden',
                      isOpen ? 'tf-drop-in' : 'tf-drop-out',
                    )}>
                      <div ref={listRef} onScroll={handleListScroll} className="max-h-72 overflow-y-auto p-1.5">
                        {loadingInitial ? (
                          <div className="py-8 flex flex-col items-center gap-2">
                            <Spinner className="w-5 h-5" />
                            <span className="text-xs text-muted">Loading…</span>
                          </div>
                        ) : groups.length === 0 ? (
                          <EmptyState compact icon={Search} title="No products found" />
                        ) : (
                          <>
                            {groups.map(g => {
                              const active = selectedGroup?.baseSku === g.baseSku;
                              return (
                                <button
                                  key={g.baseSku}
                                  type="button"
                                  onMouseDown={e => e.preventDefault()}
                                  onClick={() => selectGroup(g)}
                                  className={cn(
                                    'w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors',
                                    active ? 'bg-primary-soft' : 'hover:bg-soft',
                                  )}
                                >
                                  {g.photo_url
                                    ? <img src={g.photo_url} alt="" className="w-9 h-9 rounded-lg object-cover shrink-0 border border-line" />
                                    : <span className="w-9 h-9 rounded-lg bg-subtle flex items-center justify-center shrink-0"><Tag className="w-4 h-4 text-faint" /></span>}
                                  <span className="min-w-0 flex-1">
                                    <span className={cn('block text-sm font-medium truncate', active ? 'text-primary' : 'text-ink')}>{g.name}</span>
                                    <span className="block text-xs text-muted"><span className="font-mono">{g.baseSku}</span> · {g.variants.length} sizes</span>
                                  </span>
                                  {active && <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />}
                                </button>
                              );
                            })}
                            {loadingMore && <div className="py-3 flex justify-center"><Loader2 className="w-4 h-4 text-primary animate-spin" /></div>}
                            {!hasMore && !loadingMore && groups.length > 0 && (
                              <p className="py-2 text-center text-xs text-faint">All {groups.length} products loaded</p>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {selectedGroup ? (
                <div key={selectedGroup.baseSku} className="space-y-5 tf-fade-in">
                  {/* Selected product */}
                  <div className="p-3 rounded-xl bg-soft border border-line-soft flex items-center gap-3">
                    {selectedGroup.photo_url
                      ? <img src={selectedGroup.photo_url} alt="" className="w-12 h-12 rounded-lg object-cover border border-line shrink-0" />
                      : <span className="w-12 h-12 rounded-lg bg-surface border border-line flex items-center justify-center shrink-0"><Package className="w-5 h-5 text-faint" /></span>}
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-ink truncate">{selectedGroup.name}</p>
                      <p className="text-xs text-muted mt-0.5 truncate">
                        <span className="font-mono">{selectedGroup.baseSku}</span>
                        {selectedGroup.category && <span> · {selectedGroup.category}</span>}
                      </p>
                    </div>
                  </div>

                  {/* Size picker */}
                  <div>
                    <div className="flex items-center justify-between">
                      <p className={labelClass}>Sizes</p>
                      <div className="flex items-center gap-1 mb-1.5">
                        <Button
                          size="xs" variant="ghost"
                          onClick={() => {
                            const ids = new Set(selectedGroup.variants.map(v => v.id));
                            setSelectedIds(ids);
                            setQtyMap(q => { const n = { ...q }; selectedGroup.variants.forEach(v => { if (!n[v.id]) n[v.id] = Math.max(1, v.stock ?? 1); }); return n; });
                            setLabels([]);
                          }}
                        >
                          Select all
                        </Button>
                        <Button size="xs" variant="ghost" onClick={() => { setSelectedIds(new Set()); setLabels([]); }}>
                          Clear
                        </Button>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {selectedGroup.variants.map(v => (
                        <Chip
                          key={v.id}
                          active={selectedIds.has(v.id)}
                          onClick={() => toggleVariant(v.id)}
                          className={cn('h-9 px-4 text-sm transition-colors duration-150', v.stock === 0 && 'opacity-50')}
                        >
                          {v.size}
                        </Chip>
                      ))}
                    </div>
                  </div>

                  {/* Qty per size */}
                  {selectedVariants.length > 0 && (
                    <div className="tf-fade-in">
                      <p className={labelClass}>Labels per size</p>
                      <div className="rounded-xl border border-line divide-y divide-line-soft tf-list-in">
                        {selectedVariants.map(v => (
                          <div key={v.id} className="flex items-center gap-3 px-3 py-2.5">
                            <span className="min-w-9 h-9 px-1.5 rounded-lg bg-primary-soft text-primary text-xs font-semibold flex items-center justify-center shrink-0">
                              {v.size.slice(0, 3)}
                            </span>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-ink tabular-nums">₹{v.selling_price}</p>
                              <p className="text-xs text-muted font-mono truncate">{v.barcode}</p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                              <IconButton size="sm" variant="secondary" icon={Minus} label="Decrease" onClick={() => setQty(v.id, (qtyMap[v.id] ?? 1) - 1)} />
                              <input
                                type="number" min="1" max="999"
                                aria-label={`Labels for size ${v.size}`}
                                value={qtyMap[v.id] ?? 1}
                                onChange={e => setQty(v.id, parseInt(e.target.value))}
                                className="w-12 h-7 rounded-md border border-line bg-surface text-sm text-center font-semibold tabular-nums text-ink focus:outline-none focus:border-primary focus:ring-[3px] focus:ring-primary/15 transition-colors"
                              />
                              <IconButton size="sm" variant="secondary" icon={Plus} label="Increase" onClick={() => setQty(v.id, (qtyMap[v.id] ?? 1) + 1)} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <EmptyState compact icon={Tag} title="No product selected" description="Search and pick a product above to get started." />
              )}
            </div>

            {selectedGroup && (
              <CardFooter className="flex-col items-stretch gap-3">
                {selectedIds.size > 0 && (
                  <div className="flex items-center justify-between text-xs text-muted tf-fade-in">
                    <span><span className="font-semibold text-ink tabular-nums">{selectedIds.size}</span> size{selectedIds.size !== 1 ? 's' : ''}</span>
                    <span><span className="font-semibold text-ink tabular-nums">{totalLabels}</span> label{totalLabels !== 1 ? 's' : ''} in total</span>
                  </div>
                )}
                <Button icon={CheckCheck} block onClick={generate} disabled={selectedIds.size === 0}>
                  {selectedIds.size === 0 ? 'Select sizes to continue' : `Generate ${totalLabels} label${totalLabels !== 1 ? 's' : ''}`}
                </Button>
              </CardFooter>
            )}
          </Card>

          {/* ── Preview ───────────────────────────────────────────── */}
          <Card padding="none" className="overflow-hidden">
            <CardHeader
              bordered
              title="Preview"
              description={labels.length > 0
                ? `${labelType === 'qr' ? 'QR code' : 'Barcode'} labels · ${labels.length} sticker${labels.length !== 1 ? 's' : ''} ready to print`
                : 'Generated labels appear here'}
              actions={labels.length > 0 ? (
                <>
                  <Badge tone="primary">{labelType === 'qr' ? 'QR · 2D' : 'Barcode · 1D'}</Badge>
                  <Button size="sm" variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
                </>
              ) : undefined}
            />
            <div className="bg-soft min-h-[360px] lg:min-h-[520px]">
              {labels.length > 0 ? (
                <div className="p-4 sm:p-6">
                  <div key={labelType} className="flex flex-wrap gap-3 justify-center sm:justify-start tf-fade-in">
                    {labels.map((item, i) => (
                      <Label key={`${item.variant.id}-${i}`} type={labelType} item={item} shopName={SHOP_NAME} />
                    ))}
                  </div>
                </div>
              ) : (
                <EmptyState
                  icon={Printer}
                  title="No labels generated yet"
                  description="Select a product and sizes, then click Generate."
                  className="py-24"
                />
              )}
            </div>
          </Card>
        </div>
      </PageBody>

      {/* Hidden print area */}
      <div id="print-area">
        {labels.map((item, i) => (
          <Label key={`print-${labelType}-${item.variant.id}-${i}`} type={labelType} item={item} shopName={SHOP_NAME} />
        ))}
      </div>
    </div>
  );
}

'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useParams, useRouter } from 'next/navigation';
import {
  Package, ImageIcon, Tag, Barcode, IndianRupee,
  Box, Layers, Printer, ChevronRight, ChevronLeft, X,
  TrendingDown, ArrowLeft,
} from 'lucide-react';
import { api } from '../../../../lib/api';
import { cn, money } from '../../../../lib/utils';
import { Product, ProductVariant, ProductImage } from '../../../../types';
import {
  PageHeader, PageBody, Button, ButtonLink, Card, CardHeader, DescItem, Badge, StatusBadge,
  StatCard, EmptyState, Skeleton, Alert,
} from '../../../../components/ui';

/* ── Carousel ─────────────────────────────────────────────────── */
function Carousel({ images, className = '' }: { images: string[]; className?: string }) {
  const [idx, setIdx] = useState(0);
  const [lightbox, setLightbox] = useState(false);
  const touchRef = useRef(0);

  useEffect(() => { setIdx(0); }, [images]);

  const prev = useCallback(() => setIdx(i => (i - 1 + images.length) % images.length), [images.length]);
  const next = useCallback(() => setIdx(i => (i + 1) % images.length), [images.length]);

  if (images.length === 0) {
    return (
      <div className={cn('bg-subtle rounded-2xl flex items-center justify-center border border-line', className)}>
        <div className="flex flex-col items-center gap-2">
          <ImageIcon className="w-10 h-10 text-faint" />
          <span className="text-xs text-muted">No photo</span>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className={cn('relative group rounded-2xl overflow-hidden bg-subtle border border-line', className)}>
        <div
          className="flex h-full transition-transform duration-300 ease-out"
          style={{ transform: `translateX(-${idx * 100}%)` }}
          onTouchStart={e => { touchRef.current = e.touches[0].clientX; }}
          onTouchEnd={e => {
            const diff = touchRef.current - e.changedTouches[0].clientX;
            if (Math.abs(diff) > 50) { if (diff > 0) next(); else prev(); }
          }}
        >
          {images.map((url, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={i} src={url} alt=""
              className="w-full h-full min-w-full object-cover shrink-0 cursor-zoom-in"
              onClick={() => setLightbox(true)}
              draggable={false}
            />
          ))}
        </div>

        {images.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous photo"
              onClick={e => { e.stopPropagation(); prev(); }}
              className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface/85 backdrop-blur flex items-center justify-center shadow-card sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-surface"
            >
              <ChevronLeft className="w-4 h-4 text-ink" />
            </button>
            <button
              type="button"
              aria-label="Next photo"
              onClick={e => { e.stopPropagation(); next(); }}
              className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-surface/85 backdrop-blur flex items-center justify-center shadow-card sm:opacity-0 sm:group-hover:opacity-100 transition-opacity hover:bg-surface"
            >
              <ChevronRight className="w-4 h-4 text-ink" />
            </button>
            <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-ink/60 text-white text-[11px] font-medium tabular-nums backdrop-blur">
              {idx + 1} / {images.length}
            </span>
          </>
        )}

        {images.length > 1 && images.length <= 10 && (
          <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
            {images.map((_, i) => (
              <button
                key={i}
                type="button"
                aria-label={`Photo ${i + 1}`}
                onClick={e => { e.stopPropagation(); setIdx(i); }}
                className={cn('rounded-full transition-all duration-200', i === idx ? 'w-5 h-2 bg-white' : 'w-2 h-2 bg-white/50 hover:bg-white/80')}
              />
            ))}
          </div>
        )}
      </div>

      {lightbox && (
        <Lightbox images={images} idx={idx} onClose={() => setLightbox(false)} onPrev={prev} onNext={next} onSelect={setIdx} />
      )}
    </>
  );
}

/* ── Lightbox ────────────────────────────────────────────────── */
function Lightbox({ images, idx, onClose, onPrev, onNext, onSelect }: {
  images: string[]; idx: number;
  onClose: () => void; onPrev: () => void; onNext: () => void; onSelect: (i: number) => void;
}) {
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  const close = useCallback(() => { setClosing(true); setTimeout(onClose, 180); }, [onClose]);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') onPrev();
      if (e.key === 'ArrowRight') onNext();
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onPrev, onNext, close]);

  const hasMany = images.length > 1;
  const navBtn = 'w-10 h-10 rounded-full bg-white/10 hover:bg-white/25 flex items-center justify-center text-white active:scale-90';

  const overlay = (
    <div
      className={cn('fixed inset-0 z-[9999] flex flex-col bg-ink/90 backdrop-blur-sm', closing ? 'tf-fade-out' : 'tf-fade-in')}
      onClick={close}
    >
      {/* Top bar */}
      <div className="flex items-center justify-between px-4 py-3 shrink-0" onClick={e => e.stopPropagation()}>
        <span className="text-[13px] font-medium text-white/50 tabular-nums">
          {hasMany ? `${idx + 1} / ${images.length}` : ''}
        </span>
        <button type="button" aria-label="Close" onClick={close} className={cn(navBtn, 'w-9 h-9')}>
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Image */}
      <div className="flex-1 flex items-center justify-center px-14 overflow-hidden" onClick={close}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          key={idx}
          src={images[idx]} alt=""
          draggable={false}
          onClick={e => e.stopPropagation()}
          className={cn('max-w-full max-h-[calc(100vh-130px)] object-contain select-none rounded-xl', closing ? 'tf-pop-out' : 'tf-pop-in')}
        />
      </div>

      {/* Arrows */}
      {hasMany && (
        <>
          <button type="button" aria-label="Previous photo" onClick={e => { e.stopPropagation(); onPrev(); }} className={cn(navBtn, 'absolute left-3 top-1/2 -translate-y-1/2')}>
            <ChevronLeft className="w-5 h-5" />
          </button>
          <button type="button" aria-label="Next photo" onClick={e => { e.stopPropagation(); onNext(); }} className={cn(navBtn, 'absolute right-3 top-1/2 -translate-y-1/2')}>
            <ChevronRight className="w-5 h-5" />
          </button>
        </>
      )}

      {/* Thumbnail strip */}
      {hasMany && (
        <div className="shrink-0 flex justify-center gap-2 px-4 py-2.5 overflow-x-auto" onClick={e => e.stopPropagation()}>
          {images.map((url, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Photo ${i + 1}`}
              onClick={() => onSelect(i)}
              className={cn(
                'w-12 h-12 rounded-lg overflow-hidden shrink-0 transition-all duration-150',
                i === idx ? 'opacity-100 ring-2 ring-white ring-offset-2 ring-offset-ink' : 'opacity-40 hover:opacity-70',
              )}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="w-full h-full object-cover" draggable={false} />
            </button>
          ))}
        </div>
      )}
    </div>
  );

  return createPortal(overlay, document.body);
}

/* ── Helpers ─────────────────────────────────────────────────── */
function collectPhotos(main: string | undefined, files: ProductImage[] | undefined): string[] {
  const urls: string[] = [];
  if (main) urls.push(main);
  if (files) for (const f of files) if (f.file_url && !urls.includes(f.file_url)) urls.push(f.file_url);
  return urls;
}

function StockBadge({ stock }: { stock: number }) {
  if (stock === 0) return <StatusBadge status="out_of_stock" />;
  if (stock <= 5) return <StatusBadge status="low_stock" label={`Low — ${stock} left`} />;
  return <StatusBadge status="in_stock" label={`${stock} in stock`} />;
}

function PriceTile({ label, value, note, highlight }: { label: string; value: string; note?: string; highlight?: boolean }) {
  return (
    <div className={cn('p-3.5 rounded-xl border', highlight ? 'bg-primary-soft border-primary-line' : 'bg-soft border-line-soft')}>
      <p className={cn('text-xs font-medium', highlight ? 'text-primary' : 'text-muted')}>{label}</p>
      <p className="text-lg font-bold text-ink tabular-nums mt-0.5">{value}</p>
      {note && <p className="text-[11px] text-muted mt-0.5">{note}</p>}
    </div>
  );
}

/* ── Page ─────────────────────────────────────────────────────── */
export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [panelVisible, setPanelVisible] = useState(true);
  const [heroVisible, setHeroVisible] = useState(false);

  const selectVariant = useCallback((v: ProductVariant) => {
    setPanelVisible(false);
    setTimeout(() => { setSelectedVariant(v); setPanelVisible(true); }, 160);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get(`/api/products/${id}`);
        const p = res?.success?.data?.product;
        if (p) {
          setProduct(p);
          if (p.variants?.length) setSelectedVariant(p.variants[0]);
        }
      } catch { /* */ }
      setLoading(false);
      setTimeout(() => setHeroVisible(true), 40);
    })();
  }, [id]);

  const back = { href: '/products', label: 'Products' };

  if (loading) {
    return (
      <div>
        <PageHeader title="Product details" back={back} />
        <PageBody>
          <Card padding="lg">
            <div className="flex flex-col lg:flex-row gap-6">
              <Skeleton className="w-full lg:w-72 aspect-square rounded-2xl" />
              <div className="flex-1 space-y-4">
                <Skeleton className="h-7 w-2/3" />
                <Skeleton className="h-5 w-40" />
                <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                  {Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-24 rounded-2xl" />)}
                </div>
              </div>
            </div>
          </Card>
        </PageBody>
      </div>
    );
  }

  if (!product) {
    return (
      <div>
        <PageHeader title="Product details" back={back} />
        <PageBody>
          <Card>
            <EmptyState
              icon={Package}
              title="Product not found"
              description="It may have been deleted or the link is incorrect."
              action={<Button variant="secondary" icon={ArrowLeft} onClick={() => router.push('/products')}>Back to products</Button>}
            />
          </Card>
        </PageBody>
      </div>
    );
  }

  const variants = product.variants || [];
  const totalStock = variants.reduce((s, v) => s + v.stock, 0);
  const productPhotos = collectPhotos(product.photo_url, product.files);

  const sv = selectedVariant;
  const svPhotos = sv ? collectPhotos(sv.photo_url || product.photo_url, sv.files) : productPhotos;
  const svSelling = sv?.selling_price ?? product.selling_price;
  const svPurchase = sv?.purchase_price ?? product.purchase_price;
  const svMargin = svSelling && svPurchase ? ((svSelling - svPurchase) / svSelling * 100).toFixed(1) : null;

  return (
    <div>
      <PageHeader
        title="Product details"
        back={back}
        actions={
          <ButtonLink href={`/barcodes?product=${product.id}`} icon={Printer}>Print barcodes</ButtonLink>
        }
      />

      <PageBody className={cn('max-w-6xl transition-all duration-500', heroVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4')}>

        {/* ── Product hero ─────────────────────────────────────── */}
        <Card padding="none" className="overflow-hidden">
          <div className="flex flex-col lg:flex-row">
            {/* Photo */}
            <div className="lg:w-80 shrink-0 p-5 sm:p-6 bg-soft border-b lg:border-b-0 lg:border-r border-line-soft flex flex-col items-center">
              <Carousel images={productPhotos} className="w-full aspect-square max-w-72" />
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col gap-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-xl sm:text-2xl font-bold text-ink leading-tight tracking-tight break-words">{product.name}</h2>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <span className="font-mono text-[13px] font-medium text-ink-2 bg-subtle px-2 py-0.5 rounded-md">{product.sku}</span>
                    {product.category_info && (
                      <Badge icon={Tag}>{product.category_info.name}</Badge>
                    )}
                  </div>
                </div>
                <StatusBadge status={product.is_active ? 'active' : 'inactive'} className="shrink-0" />
              </div>

              <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
                <StatCard label="Selling price" value={money(product.selling_price)} icon={IndianRupee} tone="neutral" className="p-4" />
                <StatCard label="Purchase price" value={money(product.purchase_price)} icon={IndianRupee} tone="neutral" className="p-4" />
                <StatCard
                  label="Total stock"
                  value={String(totalStock)}
                  icon={Box}
                  tone={totalStock === 0 ? 'danger' : 'neutral'}
                  className="p-4"
                />
                <StatCard label="Sizes" value={String(variants.length)} icon={Layers} tone="neutral" className="p-4" />
              </div>

              {product.notes && (
                <dl className="bg-soft rounded-xl p-4 border border-line-soft">
                  <DescItem label="Notes" value={<span className="font-normal text-ink-2 leading-relaxed whitespace-pre-line">{product.notes}</span>} />
                </dl>
              )}
            </div>
          </div>
        </Card>

        {/* ── Variants ─────────────────────────────────────────── */}
        {variants.length > 0 && (
          <Card padding="none" className="overflow-hidden">
            <CardHeader
              bordered
              title={<span className="inline-flex items-center gap-2">Size variants <span className="text-sm font-normal text-muted tabular-nums">{variants.length}</span></span>}
              description="Pick a size to see its price, stock and barcode"
            />

            <div className="flex flex-col lg:flex-row">
              {/* Size selector */}
              <div className="lg:w-52 shrink-0 border-b lg:border-b-0 lg:border-r border-line-soft">
                <div className="p-3 flex lg:flex-col gap-1.5 overflow-x-auto scrollbar-hide">
                  {variants.map(v => {
                    const isSel = selectedVariant?.id === v.id;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => selectVariant(v)}
                        className={cn(
                          'shrink-0 flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-sm font-medium text-left transition-all duration-200 active:scale-95',
                          isSel ? 'bg-primary-soft text-primary ring-1 ring-primary-line' : 'text-ink-2 hover:bg-soft',
                        )}
                      >
                        <span className={cn(
                          'w-7 h-7 shrink-0 rounded-lg flex items-center justify-center text-xs font-semibold font-mono transition-colors duration-200',
                          isSel ? 'bg-primary text-white' : 'bg-subtle text-ink-2',
                        )}>
                          {v.size_info?.code || v.size_info?.name?.slice(0, 2) || '?'}
                        </span>
                        <span className="whitespace-nowrap">{v.size_info?.name || '—'}</span>
                        {v.stock === 0 && <Badge tone="danger" className="ml-auto">Out</Badge>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Variant detail */}
              {sv && (
                <div className={cn(
                  'flex-1 min-w-0 flex flex-col md:flex-row transition-all duration-200',
                  panelVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2',
                )}>
                  {/* Variant photo */}
                  <div className="md:w-72 shrink-0 p-5 bg-soft border-b md:border-b-0 md:border-r border-line-soft flex flex-col items-center gap-3">
                    <Carousel images={svPhotos} className="w-full aspect-square max-w-72" />
                    {svPhotos.length > 1 && (
                      <div className="flex gap-1.5 flex-wrap justify-center">
                        {svPhotos.map((url, i) => (
                          <div key={i} className="w-10 h-10 rounded-lg overflow-hidden border border-line">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={url} alt="" className="w-full h-full object-cover" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Variant info */}
                  <div className="flex-1 min-w-0 p-5 sm:p-6 flex flex-col gap-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-lg font-semibold text-ink">{sv.size_info?.name || 'Unknown size'}</h3>
                          {sv.size_info?.code && (
                            <span className="px-1.5 py-0.5 rounded-md bg-subtle text-ink-2 text-xs font-medium font-mono">{sv.size_info.code}</span>
                          )}
                        </div>
                        <div className="mt-2"><StockBadge stock={sv.stock} /></div>
                      </div>
                      <StatusBadge status={sv.is_active ? 'active' : 'inactive'} className="shrink-0" />
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                      <PriceTile label="Selling price" value={money(svSelling)} note={sv.selling_price == null ? 'From product' : undefined} highlight />
                      <PriceTile label="Purchase price" value={money(svPurchase)} note={sv.purchase_price == null ? 'From product' : undefined} />
                      {svMargin && <PriceTile label="Margin" value={`${svMargin}%`} />}
                    </div>

                    <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 rounded-xl border border-line-soft p-4">
                      <DescItem
                        label="Barcode"
                        value={
                          <span className="inline-flex items-center gap-1.5">
                            <Barcode className="w-3.5 h-3.5 text-faint" />
                            <span className="font-mono tracking-wider">{sv.barcode || '—'}</span>
                          </span>
                        }
                      />
                      <DescItem label="Stock" value={<span className="tabular-nums">{sv.stock} units</span>} />
                      <DescItem
                        label="Reorder level"
                        value={
                          <span className="inline-flex items-center gap-1.5 tabular-nums">
                            <TrendingDown className="w-3.5 h-3.5 text-faint" />
                            {sv.reorder_level ?? '—'} units
                          </span>
                        }
                      />
                      <DescItem label="Size code" value={<span className="font-mono">{sv.size_info?.code || '—'}</span>} />
                      <DescItem
                        label="Variant ID"
                        className="sm:col-span-2"
                        value={<span className="font-mono text-xs font-normal text-muted select-all">{sv.id}</span>}
                      />
                    </dl>

                    {sv.reorder_level != null && sv.stock <= sv.reorder_level && sv.stock > 0 && (
                      <Alert tone="warning">Stock is at or below the reorder level. Consider restocking soon.</Alert>
                    )}
                  </div>
                </div>
              )}
            </div>
          </Card>
        )}

        {variants.length === 0 && (
          <Card>
            <EmptyState icon={Layers} title="No size variants yet" description="Add sizes from the product form to track stock per size." />
          </Card>
        )}
      </PageBody>
    </div>
  );
}

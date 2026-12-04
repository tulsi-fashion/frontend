'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { Trash2, X, ShoppingCart, CheckCircle2, Copy, Printer, Check, ReceiptText, PackagePlus, Plus, Minus, Phone, User, ScanLine } from 'lucide-react';
import { api } from '../../../lib/api';
import { useBillScan } from '../../../lib/billScan';
import { money, today, formatDate, cn } from '../../../lib/utils';
import { Product, Sale, Customer, Shop, StitchingSuggestion, MEASUREMENT_FIELDS } from '../../../types';
import PosReceipt, { POS_RECEIPT_CSS, printPosReceipt } from '../../../components/PosReceipt';
import StitchingPanel, { StitchingSwitch, defaultStitchLabel } from '../../../components/StitchingPanel';
import QuickStockModal from '../../../components/QuickStockModal';
import { useCartStore, BillableProduct, resolvePieces, pieceHasValue, itemStitchTotal } from '../../../store/cartStore';
import {
  PageHeader, PageBody, Button, IconButton, Input, SearchInput, Field, Card, CardHeader, Badge,
  EmptyState, Spinner, Segmented, Modal, ConfirmDialog, showToast,
} from '../../../components/ui';

const PAYMENT_METHODS = ['Cash', 'UPI', 'Card', 'Bank Transfer', 'Credit/Due'];
const PAYMENT_LABELS: Record<string, string> = { 'Bank Transfer': 'Bank', 'Credit/Due': 'Due' };

/** Dropdown of matching customers under the phone / name inputs. */
function CustomerSuggestList({ list, activeIdx, onPick, onHover }: {
  list: Customer[]; activeIdx: number; onPick: (c: Customer) => void; onHover: (i: number) => void;
}) {
  return (
    <ul className="absolute z-20 left-0 right-0 top-full mt-1.5 bg-surface border border-line rounded-xl shadow-pop max-h-60 overflow-y-auto p-1 tf-drop-in">
      {list.map((c, i) => (
        <li
          key={c.id}
          onMouseDown={e => { e.preventDefault(); onPick(c); }}
          onMouseEnter={() => onHover(i)}
          className={cn('px-3 py-2 rounded-lg cursor-pointer transition-colors', i === activeIdx ? 'bg-primary-soft' : 'hover:bg-soft')}
        >
          <p className="text-sm font-medium text-ink">{c.name || '—'}</p>
          <p className="text-xs text-muted"><span className="font-mono">{c.phone || '—'}</span>{c.company ? ' · ' + c.company : ''}</p>
        </li>
      ))}
    </ul>
  );
}

/** Tile button in the "Share bill" grid of the success dialog. */
function ShareTile({ onClick, icon, label, className }: { onClick: () => void; icon: React.ReactNode; label: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-medium transition-all duration-150 active:scale-95',
        className ?? 'bg-surface border-line text-ink-2 hover:border-primary-line hover:bg-primary-soft hover:text-primary',
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

/** Row in the summary panel. */
function SumRow({ label, children, className }: { label: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-center justify-between gap-3 text-sm', className)}>
      <span className="text-muted">{label}</span>
      <span className="font-semibold text-ink tabular-nums">{children}</span>
    </div>
  );
}

export default function BillingPage() {
  const [clearOpen, setClearOpen] = useState(false);
  const { items, addItem, removeItem, updateQty, clearCart, subtotal, stitchingTotal, totalCogs } = useCartStore();
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<BillableProduct[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerLookupState, setCustomerLookupState] = useState<'idle' | 'searching' | 'found' | 'new'>('idle');
  const phoneLookupRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [customerSuggestions, setCustomerSuggestions] = useState<Customer[]>([]);
  const [customerSuggestOpen, setCustomerSuggestOpen] = useState<null | 'name' | 'phone'>(null);
  const [customerSuggestIdx, setCustomerSuggestIdx] = useState(-1);
  const customerSuggestRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const customerSearchIdRef = useRef(0);
  const [discount, setDiscount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [amountPaid, setAmountPaid] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [popupOpen, setPopupOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [posOpen, setPosOpen] = useState(false);
  const [posLoading, setPosLoading] = useState(false);
  const [posData, setPosData] = useState<{ sale: Sale; shop: Shop | null } | null>(null);
  const posReceiptRef = useRef<HTMLDivElement>(null);
  const [savedMeasurements, setSavedMeasurements] = useState<StitchingSuggestion[]>([]);
  const [stockProduct, setStockProduct] = useState<BillableProduct | null>(null);
  const measureFetchIdRef = useRef(0);

  // Past stitching measurements for a repeat customer → shown as quick-fill chips
  async function fetchSavedMeasurements(phone: string) {
    const id = ++measureFetchIdRef.current;
    if (phone.length !== 10) { setSavedMeasurements([]); return; }
    try {
      const res = await api.get(`/api/stitchings/suggestions?phone=${encodeURIComponent(phone)}`);
      if (id !== measureFetchIdRef.current) return;
      const list = res?.success?.data?.suggestions;
      setSavedMeasurements(Array.isArray(list) ? list : []);
    } catch {
      if (id === measureFetchIdRef.current) setSavedMeasurements([]);
    }
  }

  // All totals are live-derived from cart items + discount — any change updates everything.
  const sub = subtotal(); // includes stitching charges
  const stitchSum = stitchingTotal();
  const cogs = totalCogs();
  const disc = Math.min(Math.max(Number(discount) || 0, 0), sub);
  const total = sub - disc;
  const estProfit = sub - disc - cogs;

  // Derive the Amount Paid displayed value & numeric paid in a single render pass
  // (no setState inside useEffect — avoids the two-render flicker that made the
  // Complete Sale button jump when quantity changed).
  const defaultPaidStr = paymentMethod === 'Credit/Due' ? '0' : total.toFixed(2);
  const paidStr = paidTouched ? amountPaid : defaultPaidStr;
  const paid = Number(paidStr) || 0;
  const remaining = Math.max(0, total - paid);

  // Stitched pieces are numbered across the whole bill (1, 2, 3…) for default labels
  const stitchStartNo: Record<string, number> = {};
  items.reduce((n, i) => { stitchStartNo[i.variant_id] = n; return i.stitching ? n + i.qty : n; }, 1);

  // When a sale lands, the dialog is first mounted in its closed state so
  // transition classes have an "off" frame to animate from. Two rAFs is more
  // reliable than one across browsers.
  useEffect(() => {
    if (!completedSale) return;
    const r1 = requestAnimationFrame(() => {
      const r2 = requestAnimationFrame(() => setPopupOpen(true));
      cleanupRef.current = () => cancelAnimationFrame(r2);
    });
    return () => { cancelAnimationFrame(r1); cleanupRef.current?.(); };
  }, [completedSale]);

  // Click outside the Product Search panel → close results and clear query
  useEffect(() => {
    function onDocMouseDown(e: MouseEvent) {
      if (!searchBoxRef.current) return;
      if (searchBoxRef.current.contains(e.target as Node)) return;
      if (stockProduct) return; // clicks inside the Update Stock popup shouldn't wipe the results
      if (!searchQuery && searchResults.length === 0) return;
      setSearchQuery('');
      setSearchResults([]);
    }
    document.addEventListener('mousedown', onDocMouseDown);
    return () => document.removeEventListener('mousedown', onDocMouseDown);
  }, [searchQuery, searchResults.length, stockProduct]);

  async function lookupCustomerByPhone(phone: string) {
    const digits = phone.replace(/\D/g, '');
    fetchSavedMeasurements(digits);
    if (digits.length < 10) { setCustomerLookupState('idle'); return; }
    setCustomerLookupState('searching');
    try {
      const res = await api.get(`/api/customers?search=${encodeURIComponent(digits)}&limit=1`);
      const customers = res?.success?.data?.customers;
      if (Array.isArray(customers) && customers.length > 0) {
        const found = customers[0];
        setCustomerName(found.name);
        setCustomerLookupState('found');
      } else {
        setCustomerLookupState('new');
      }
    } catch {
      setCustomerLookupState('idle');
    }
  }

  function handlePhoneChange(value: string) {
    const digits = value.replace(/\D/g, '').slice(0, 10);
    setCustomerPhone(digits);
    setCustomerLookupState('idle');
    if (phoneLookupRef.current) clearTimeout(phoneLookupRef.current);
    phoneLookupRef.current = setTimeout(() => lookupCustomerByPhone(digits), 500);
    scheduleCustomerSuggest(digits, 'phone');
  }

  function handleNameChange(value: string) {
    const clean = value.replace(/[^a-zA-Z0-9 ]/g, '');
    setCustomerName(clean);
    scheduleCustomerSuggest(clean, 'name');
  }

  function scheduleCustomerSuggest(query: string, field: 'name' | 'phone') {
    if (customerSuggestRef.current) clearTimeout(customerSuggestRef.current);
    const q = query.trim();
    if (q.length < 2) { setCustomerSuggestions([]); setCustomerSuggestOpen(null); setCustomerSuggestIdx(-1); return; }
    setCustomerSuggestOpen(field);
    setCustomerSuggestIdx(-1);
    customerSuggestRef.current = setTimeout(() => fetchCustomerSuggestions(q), 250);
  }

  function handleCustomerKeyDown(e: React.KeyboardEvent<HTMLInputElement>, field: 'name' | 'phone') {
    if (customerSuggestOpen !== field || customerSuggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCustomerSuggestIdx(i => (i + 1) % customerSuggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCustomerSuggestIdx(i => (i <= 0 ? customerSuggestions.length - 1 : i - 1));
    } else if (e.key === 'Enter') {
      if (customerSuggestIdx >= 0) {
        e.preventDefault();
        pickCustomer(customerSuggestions[customerSuggestIdx]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setCustomerSuggestOpen(null);
      setCustomerSuggestIdx(-1);
    }
  }

  async function fetchCustomerSuggestions(q: string) {
    const id = ++customerSearchIdRef.current;
    try {
      const res = await api.get(`/api/customers?search=${encodeURIComponent(q)}&limit=6`);
      if (id !== customerSearchIdRef.current) return;
      const list: Customer[] = Array.isArray(res?.success?.data?.customers) ? res.success.data.customers : [];
      setCustomerSuggestions(list);
    } catch {
      if (id !== customerSearchIdRef.current) return;
      setCustomerSuggestions([]);
    }
  }

  function pickCustomer(c: Customer) {
    setCustomerName(c.name || '');
    setCustomerPhone(c.phone || '');
    setCustomerLookupState('found');
    fetchSavedMeasurements((c.phone || '').replace(/\D/g, ''));
    setCustomerSuggestions([]);
    setCustomerSuggestOpen(null);
    setCustomerSuggestIdx(-1);
  }

  // Scanned an old POS receipt → bill this same customer again
  useBillScan(bill => {
    const phone = (bill.customer_phone || '').replace(/\D/g, '');
    if (phone.length !== 10) {
      showToast(`${bill.invoice_no} is a walk-in bill — no customer to fill in`, 'error');
      return;
    }
    pickCustomer({ name: bill.customer_name || '', phone } as Customer);
    showToast(`Customer from ${bill.invoice_no}: ${bill.customer_name || phone}`);
  });


  const searchIdRef = useRef(0);

  const handleSearch = useCallback(async (q: string) => {
    if (!q.trim()) { setSearchResults([]); return; }
    setSearchLoading(true);
    const id = ++searchIdRef.current;
    try {
      const data = await api.get(`/api/products?search=${encodeURIComponent(q)}`);
      if (id !== searchIdRef.current) return; // stale response — a newer request is in flight
      const products: Product[] = Array.isArray(data?.success?.data?.products) ? data.success.data.products : [];
      const flat: BillableProduct[] = [];
      for (const p of products) {
        if (p.variants && p.variants.length > 0) {
          for (const v of p.variants) {
            flat.push({
              id: v.id,
              product_id: p.id,
              sku: p.sku,
              barcode: v.barcode,
              name: p.name,
              size: v.size_info?.name || '—',
              purchase_price: v.purchase_price ?? p.purchase_price,
              selling_price: v.selling_price ?? p.selling_price,
              stock: v.stock,
              photo_url: p.photo_url,
            });
          }
        }
      }
      setSearchResults(flat.slice(0, 10));
    } catch {
      if (id !== searchIdRef.current) return;
      setSearchResults([]);
    } finally {
      if (id === searchIdRef.current) setSearchLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!searchQuery.trim()) { setSearchResults([]); return; }
    const t = setTimeout(() => handleSearch(searchQuery), 300);
    return () => clearTimeout(t);
  }, [searchQuery, handleSearch]);

  async function handleCompleteSale() {
    if (items.length === 0) { showToast('Cart is empty', 'error'); return; }
    if (total <= 0) { showToast('Total must be greater than 0', 'error'); return; }
    if (!customerName.trim()) { showToast('Customer name is required', 'error'); return; }
    if (customerPhone.length !== 10) { showToast('Enter a valid 10-digit phone number', 'error'); return; }
    for (const it of items) {
      if (!it.stitching) continue;
      const missing = resolvePieces(it).findIndex(p => !pieceHasValue(p));
      if (missing >= 0) {
        showToast(`Enter stitching measurements for ${it.name}${it.qty > 1 ? ` (piece ${missing + 1})` : ''}`, 'error');
        return;
      }
    }

    let payStatus: 'paid' | 'partial' | 'due' = 'paid';
    if (paymentMethod === 'Credit/Due') {
      payStatus = 'due';
    } else if (paid < total) {
      payStatus = 'partial';
    }

    setSubmitting(true);
    try {
      const now = new Date();
      const timeStr = now.toISOString().slice(11, 19); // HH:MM:SS (locale-safe)

      const saleData = {
        customer_name: customerName || 'Walk-in',
        customer_phone: customerPhone,
        items: items.map(i => ({
          variant_id: i.variant_id,
          product_id: i.product_id,
          qty: i.qty,
          price: i.price,
          stitching: i.stitching,
          ...(i.stitching && {
            measurements: resolvePieces(i).map((p, idx) => ({
              label: (p.label_touched && p.label.trim()) || defaultStitchLabel(customerName, stitchStartNo[i.variant_id] + idx),
              notes: p.notes.trim() || undefined,
              price: Math.max(0, Number(p.price) || 0),
              ...Object.fromEntries(
                MEASUREMENT_FIELDS.filter(f => Number(p.values[f.key]) > 0).map(f => [f.key, Number(p.values[f.key])])
              ),
            })),
          }),
        })),
        discount: disc,
        amount_paid: paymentMethod === 'Credit/Due' ? 0 : paid,
        payment_method: paymentMethod,
        date: today(),
        time: timeStr,
      };

      const result = await api.post('/api/sales', saleData);
      const sale: Sale = result?.success?.data?.sale;

      if (!sale?.id) {
        showToast(result?.error?.message || 'Failed to create sale', 'error');
        return;
      }

      setCompletedSale(sale);
      setPopupOpen(false);
      setCopied(false);
      clearCart();
      setCustomerName('');
      setCustomerPhone('');
      setCustomerLookupState('idle');
      setSavedMeasurements([]);
      setDiscount('0');
      setPaymentMethod('Cash');
      setAmountPaid('');
      setPaidTouched(false);
      showToast(`Bill ${sale.invoice_no} created!`);
    } catch (err: any) {
      console.error('[handleCompleteSale]', err);
      showToast(err?.message || 'Failed to create sale', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  function handleWhatsApp() {
    if (!completedSale) return;
    const phone = completedSale.customer_phone?.replace(/\D/g, '');
    if (!phone) { showToast('No phone number to send WhatsApp', 'error'); return; }
    if (!completedSale.customer_id) {
      showToast('Customer link unavailable for this bill', 'error');
      return;
    }
    const link = `${window.location.origin}/invoice/${encodeURIComponent(completedSale.invoice_no)}/${completedSale.customer_id}`;
    const msg =
`*Tulshi Fashion*
━━━━━━━━━━━━━━━━
Hi ${completedSale.customer_name || 'there'}

*Date:* ${formatDate(completedSale.date)}
*Invoice:* ${completedSale.invoice_no}

*View your bill:*
${link}

━━━━━━━━━━━━━━━━
We truly appreciate your visit! Thank You!`;
    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  }

  function handleClosePopup() {
    setPopupOpen(false);
    setPosOpen(false);
    // Clear sale after exit animation finishes
    setTimeout(() => { setCompletedSale(null); setCopied(false); setPosData(null); }, 250);
  }

  async function handleOpenPos() {
    if (!completedSale) return;
    setPosOpen(true);
    if (posData?.sale.id === completedSale.id) return;

    // Fetch the full bill (items + shop details) for the receipt.
    setPosLoading(true);
    try {
      const res = await api.get(`/api/sales/${completedSale.id}`);
      const sale: Sale | undefined = res?.success?.data?.sale;
      if (!sale?.id) {
        showToast(res?.error?.message || 'Failed to load bill', 'error');
        setPosOpen(false);
        return;
      }
      setPosData({ sale, shop: res?.success?.data?.shop || null });
    } catch {
      showToast('Failed to load bill', 'error');
      setPosOpen(false);
    } finally {
      setPosLoading(false);
    }
  }

  function handlePrintPos() {
    if (!posReceiptRef.current || !posData) return;
    printPosReceipt(posReceiptRef.current, `POS Bill ${posData.sale.invoice_no}`);
  }

  async function handleCopyLink() {
    if (!completedSale?.customer_id) {
      showToast('Customer link unavailable for this bill', 'error');
      return;
    }
    const link = `${window.location.origin}/invoice/${encodeURIComponent(completedSale.invoice_no)}/${completedSale.customer_id}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      showToast('Link copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast('Failed to copy link', 'error');
    }
  }

  function handlePrint() {
    if (!completedSale?.customer_id) {
      showToast('Customer link unavailable for this bill', 'error');
      return;
    }
    const link = `/invoice/${encodeURIComponent(completedSale.invoice_no)}/${completedSale.customer_id}?print=1`;
    window.open(link, '_blank');
  }

  const totalQty = items.reduce((n, i) => n + i.qty, 0);
  const isDue = paymentMethod === 'Credit/Due';
  const canSave = !(submitting || items.length === 0 || total <= 0 || !customerName.trim() || customerPhone.length !== 10);

  return (
    <div>
      <PageHeader title="New bill" subtitle="Scan or search products, add the customer and save the bill" />

      {/* Bill generated dialog */}
      {completedSale && (
        <Modal
          open={popupOpen}
          onClose={handleClosePopup}
          icon={CheckCircle2}
          title="Bill generated"
          description={<>Invoice <span className="font-mono font-semibold text-primary">{completedSale.invoice_no}</span></>}
          size="md"
          footer={<Button size="lg" block onClick={handleClosePopup} icon={Plus}>New bill</Button>}
        >
          <dl className="rounded-xl bg-soft border border-line-soft p-4 space-y-2.5 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Customer</dt><dd className="font-medium text-ink text-right">{completedSale.customer_name || '—'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Payment</dt><dd className="font-medium text-ink">{completedSale.payment_method}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Paid</dt><dd className="font-semibold text-success tabular-nums">{money(completedSale.amount_paid)}</dd></div>
            {completedSale.amount_due > 0 && (
              <div className="flex justify-between gap-3"><dt className="text-muted">Due</dt><dd className="font-semibold text-danger tabular-nums">{money(completedSale.amount_due)}</dd></div>
            )}
            <div className="flex justify-between items-baseline gap-3 pt-2.5 border-t border-line">
              <dt className="font-medium text-ink">Total</dt>
              <dd className="text-xl font-bold text-ink tabular-nums">{money(completedSale.total)}</dd>
            </div>
          </dl>

          <p className="text-[13px] font-medium text-ink-2 mt-5 mb-2">Share bill</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <ShareTile
              onClick={handleWhatsApp}
              label="WhatsApp"
              className="bg-[#25d366]/10 border-[#25d366]/30 text-success hover:bg-[#25d366] hover:border-[#25d366] hover:text-white"
              icon={
                <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current" aria-hidden="true">
                  <path d="M20.52 3.48A11.9 11.9 0 0 0 12.06 0C5.49 0 .14 5.33.13 11.88a11.8 11.8 0 0 0 1.6 5.94L0 24l6.33-1.65a11.9 11.9 0 0 0 5.72 1.45h.01c6.57 0 11.92-5.33 11.93-11.88a11.8 11.8 0 0 0-3.47-8.44ZM12.06 21.8h-.01a9.9 9.9 0 0 1-5.04-1.38l-.36-.21-3.75.98 1-3.65-.24-.37A9.84 9.84 0 0 1 2.13 11.88C2.14 6.44 6.6 2 12.07 2a9.86 9.86 0 0 1 7.03 2.91 9.78 9.78 0 0 1 2.9 7A9.9 9.9 0 0 1 12.06 21.8Zm5.45-7.4c-.3-.15-1.77-.87-2.04-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.95 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.47a9.05 9.05 0 0 1-1.66-2.06c-.17-.3-.02-.46.13-.6.14-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.6-.92-2.2-.24-.57-.49-.5-.67-.5l-.57-.01a1.1 1.1 0 0 0-.8.37c-.27.3-1.04 1.02-1.04 2.47 0 1.46 1.07 2.86 1.22 3.06.15.2 2.1 3.2 5.08 4.48.71.3 1.26.49 1.69.63.71.22 1.35.19 1.86.12.57-.09 1.77-.72 2.02-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
                </svg>
              }
            />
            <ShareTile
              onClick={handleCopyLink}
              label={copied ? 'Copied' : 'Copy link'}
              icon={
                <span className="relative w-5 h-5">
                  <Copy className={`w-5 h-5 absolute inset-0 transition-all duration-200 ${copied ? 'opacity-0 scale-50 rotate-45' : 'opacity-100 scale-100 rotate-0'}`} />
                  <Check className={`w-5 h-5 absolute inset-0 text-success transition-all duration-200 ${copied ? 'opacity-100 scale-100 rotate-0' : 'opacity-0 scale-50 -rotate-45'}`} />
                </span>
              }
            />
            <ShareTile onClick={handlePrint} label="Print bill" icon={<Printer className="w-5 h-5" />} />
            <ShareTile onClick={handleOpenPos} label="POS bill" icon={<ReceiptText className="w-5 h-5" />} />
          </div>
        </Modal>
      )}

      {/* Quick restock for an out-of-stock search result */}
      <QuickStockModal
        product={stockProduct}
        onClose={() => setStockProduct(null)}
        onUpdated={(variantId, newStock) =>
          setSearchResults(rs => rs.map(r => r.id === variantId ? { ...r, stock: newStock } : r))
        }
      />

      {/* POS Bill (thermal receipt) — view & print only */}
      <Modal
        open={posOpen}
        onClose={() => setPosOpen(false)}
        title="POS bill"
        size="sm"
        footer={posLoading || !posData ? undefined : (
          <Button variant="dark" icon={Printer} block onClick={handlePrintPos}>Print POS bill</Button>
        )}
      >
        <style>{POS_RECEIPT_CSS}</style>
        {posLoading || !posData ? (
          <div className="py-16 flex flex-col items-center gap-3 tf-fade-in">
            <Spinner />
            <span className="text-xs text-muted">Loading bill…</span>
          </div>
        ) : (
          <div className="tf-fade-in bg-subtle rounded-xl p-3 border border-line-soft">
            <div className="shadow-card">
              <PosReceipt ref={posReceiptRef} sale={posData.sale} shop={posData.shop} />
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        onConfirm={() => { clearCart(); setClearOpen(false); }}
        title="Clear the cart?"
        message="All items and stitching details in this bill will be removed."
        confirmLabel="Clear cart"
      />

      <PageBody>
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-5 items-start">
          {/* LEFT: product search + cart */}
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
                      <h2 className="text-[15px] font-semibold text-ink leading-snug">Scan or search</h2>
                      <p className="text-xs text-muted">Name, SKU or barcode</p>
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
                  onChange={setSearchQuery}
                  placeholder="Search by name, SKU, barcode…"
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
                          {out ? (
                            <Button size="sm" variant="secondary" icon={PackagePlus} onClick={() => setStockProduct(p)} className="shrink-0">
                              Update stock
                            </Button>
                          ) : (
                            <Button size="sm" icon={Plus} onClick={() => { addItem(p); }} className="shrink-0 tf-fade-in">
                              Add
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            {/* Cart */}
            <Card padding="md">
              <CardHeader
                title={
                  <span className="inline-flex items-center gap-2">
                    Cart
                    <Badge tone={items.length ? 'primary' : 'neutral'}>{items.length} item{items.length !== 1 ? 's' : ''}</Badge>
                  </span>
                }
                actions={items.length > 0 ? (
                  <Button size="xs" variant="ghost" icon={X} onClick={() => setClearOpen(true)} className="text-danger hover:text-danger hover:bg-danger-soft tf-fade-in">
                    Clear
                  </Button>
                ) : undefined}
              />

              {items.length === 0 ? (
                <EmptyState
                  icon={ShoppingCart}
                  title="Cart is empty"
                  description="Scan or search a product to begin."
                  compact
                />
              ) : (
                <div className="space-y-2.5">
                  {items.map(item => {
                    const stitch = itemStitchTotal(item);
                    return (
                      <div
                        key={item.variant_id}
                        className={cn(
                          'p-3.5 rounded-xl border transition-colors duration-300 tf-list-in',
                          item.stitching ? 'bg-primary-soft/40 border-primary-line' : 'bg-surface border-line',
                        )}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-ink truncate">{item.name}</p>
                            <p className="text-xs text-muted mt-0.5">
                              <span className="font-mono">{item.sku}</span> · Size {item.size} · <span className="tabular-nums">{money(item.price)}</span> each
                            </p>
                            <StitchingSwitch item={item} />
                          </div>
                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            <div className="inline-flex items-center rounded-lg border border-line bg-surface shadow-card">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() => updateQty(item.variant_id, item.qty - 1)}
                                className="w-8 h-8 flex items-center justify-center text-muted hover:text-ink hover:bg-subtle rounded-l-lg active:scale-90 transition-colors"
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
                            <IconButton icon={Trash2} label="Remove item" variant="danger" size="sm" onClick={() => removeItem(item.variant_id)} />
                          </div>
                        </div>
                        <StitchingPanel item={item} suggestions={savedMeasurements} customerName={customerName} startNo={stitchStartNo[item.variant_id]} />
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </div>

          {/* RIGHT: customer + checkout (sticky on desktop) */}
          <div className="lg:sticky lg:top-4 space-y-5">
            {/* Customer */}
            <Card padding="md" className="relative z-20">
              <CardHeader
                title={<>Customer <span className="text-danger">*</span></>}
                actions={
                  <>
                    {customerLookupState === 'found' && <Badge tone="success" dot className="tf-fade-in">Existing customer</Badge>}
                    {customerLookupState === 'new' && <Badge tone="primary" dot className="tf-fade-in">New customer — will be saved</Badge>}
                    {customerLookupState === 'searching' && (
                      <span className="text-xs text-muted flex items-center gap-1.5 tf-fade-in">
                        <Spinner className="w-3.5 h-3.5 border-[1.5px]" /> Looking up…
                      </span>
                    )}
                  </>
                }
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                <Field label="Phone">
                  <div className="relative">
                    <Input
                      icon={Phone}
                      value={customerPhone}
                      onChange={e => handlePhoneChange(e.target.value)}
                      onKeyDown={e => handleCustomerKeyDown(e, 'phone')}
                      onFocus={() => { if (customerPhone.trim().length >= 2 && customerSuggestions.length > 0) setCustomerSuggestOpen('phone'); }}
                      onBlur={() => setTimeout(() => setCustomerSuggestOpen(cur => cur === 'phone' ? null : cur), 150)}
                      placeholder="10-digit number"
                      inputMode="numeric"
                      pattern="[0-9]{10}"
                      maxLength={10}
                      className="font-mono tabular-nums"
                      suffix={<span className="pr-1 text-xs text-faint">+91</span>}
                    />
                    {customerSuggestOpen === 'phone' && customerSuggestions.length > 0 && (
                      <CustomerSuggestList list={customerSuggestions} activeIdx={customerSuggestIdx} onPick={pickCustomer} onHover={setCustomerSuggestIdx} />
                    )}
                  </div>
                </Field>
                <Field label="Name">
                  <div className="relative">
                    <Input
                      icon={User}
                      value={customerName}
                      onChange={e => handleNameChange(e.target.value)}
                      onKeyDown={e => handleCustomerKeyDown(e, 'name')}
                      onFocus={() => { if (customerName.trim().length >= 2 && customerSuggestions.length > 0) setCustomerSuggestOpen('name'); }}
                      pattern="[A-Za-z0-9 ]*"
                      maxLength={60}
                      onBlur={() => setTimeout(() => setCustomerSuggestOpen(cur => cur === 'name' ? null : cur), 150)}
                      placeholder={customerLookupState === 'searching' ? 'Looking up name…' : 'Customer name'}
                      suffix={customerLookupState === 'found' ? <CheckCircle2 className="w-4 h-4 mr-1 text-success tf-fade-in" /> : undefined}
                    />
                    {customerSuggestOpen === 'name' && customerSuggestions.length > 0 && (
                      <CustomerSuggestList list={customerSuggestions} activeIdx={customerSuggestIdx} onPick={pickCustomer} onHover={setCustomerSuggestIdx} />
                    )}
                  </div>
                </Field>
              </div>
            </Card>

            <Card padding="none">
              <CardHeader bordered title="Summary" actions={<Badge tone="primary" dot>Live</Badge>} />
              <div className="p-5 space-y-3">
                <SumRow label="Items">{items.length} <span className="font-normal text-muted">({totalQty} qty)</span></SumRow>
                <div className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${stitchSum > 0 ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 -mt-3'}`}>
                  <div className="overflow-hidden min-h-0">
                    <SumRow label="Stitching charges">{money(stitchSum)}</SumRow>
                  </div>
                </div>
                <SumRow label="Subtotal">{money(sub)}</SumRow>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <label htmlFor="bill-discount" className="text-muted">Discount</label>
                  <Input
                    id="bill-discount"
                    type="number"
                    min="0"
                    max={sub}
                    step="0.01"
                    prefix="₹"
                    inputSize="sm"
                    wrapperClassName="w-32"
                    className="text-right font-semibold tabular-nums"
                    value={discount}
                    onChange={e => setDiscount(e.target.value)}
                  />
                </div>

                <div className="flex items-end justify-between gap-3 pt-4 mt-1 border-t border-line">
                  <span className="text-sm font-medium text-ink-2 pb-1">Total</span>
                  <span key={total} className="text-3xl font-bold text-ink tabular-nums tracking-tight tf-fade-in">{money(total)}</span>
                </div>

                <Field label="Payment method" className="pt-2">
                  <Segmented
                    block
                    size="sm"
                    value={paymentMethod}
                    onChange={v => { setPaymentMethod(v); setPaidTouched(false); }}
                    options={PAYMENT_METHODS.map(m => ({ value: m, label: PAYMENT_LABELS[m] ?? m }))}
                  />
                </Field>

                <div className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${isDue ? 'grid-rows-[0fr] opacity-0 -mt-3' : 'grid-rows-[1fr] opacity-100'}`}>
                  <div className="overflow-hidden min-h-0">
                    <Field
                      label="Amount paid"
                      htmlFor="bill-paid"
                      action={paidTouched ? (
                        <button
                          type="button"
                          onClick={() => { setPaidTouched(false); setAmountPaid(''); }}
                          className="font-medium text-primary hover:underline tf-fade-in"
                        >
                          Reset to total
                        </button>
                      ) : undefined}
                    >
                      <Input
                        id="bill-paid"
                        type="number"
                        min="0"
                        step="0.01"
                        prefix="₹"
                        className="font-semibold tabular-nums"
                        value={paidStr}
                        onChange={e => { setPaidTouched(true); setAmountPaid(e.target.value); }}
                      />
                    </Field>
                  </div>
                </div>

                <div className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${(remaining > 0 && !isDue) ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 -mt-3'}`}>
                  <div className="overflow-hidden min-h-0">
                    <div className="flex justify-between items-center px-3.5 py-2.5 rounded-xl bg-warning-soft border border-warning-line text-sm">
                      <span className="font-medium text-warning">Remaining due</span>
                      <span className="font-bold text-warning tabular-nums">{money(remaining)}</span>
                    </div>
                  </div>
                </div>

                <div className={`grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out ${isDue ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0 -mt-3'}`}>
                  <div className="overflow-hidden min-h-0">
                    <div className="flex justify-between items-center px-3.5 py-2.5 rounded-xl bg-danger-soft border border-danger-line text-sm">
                      <span className="font-medium text-danger">Full amount due</span>
                      <span className="font-bold text-danger tabular-nums">{money(total)}</span>
                    </div>
                  </div>
                </div>

                <div className="pt-2">
                  <Button size="lg" block loading={submitting} disabled={!canSave} onClick={handleCompleteSale}>
                    {submitting ? 'Saving…' : 'Save bill'}
                  </Button>
                  <p className={`text-xs text-muted text-center mt-2 transition-opacity duration-200 ${items.length > 0 && !submitting && (!customerName.trim() || customerPhone.length !== 10) ? 'opacity-100' : 'opacity-0'}`}>
                    Add customer name and 10-digit phone to save
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </PageBody>
    </div>
  );
}

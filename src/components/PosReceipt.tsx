import { forwardRef, useEffect, useRef } from 'react';
import { formatDate } from '../lib/utils';
import type { InvoiceSale, InvoiceShop, InvoiceEdit } from './InvoiceBody';

/**
 * Retail e-bill style (80mm roll): thermal-printer monospace, pure black, dashed rules, 3-line item blocks
 * (Description/QTY/Unit Amt · Item Code/Total Amt), amount in words and an invoice barcode.
 * Plain CSS (no Tailwind) so the same markup renders identically on screen and in the print iframe.
 */
export const POS_RECEIPT_CSS = `
.pos-receipt { width: 72mm; margin: 0 auto; padding: 5mm 3mm 6mm; background: #fff; color: #000;
  /* Thermal-printer look: monospace, pure black, bold strokes. Thin/grey sans text breaks up on thermal heads. */
  font-family: 'Consolas', 'Lucida Console', 'Courier New', monospace;
  font-size: 11.5px; line-height: 1.4; font-weight: 700;
  -webkit-font-smoothing: none; font-smooth: never; text-rendering: geometricPrecision;
  -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.pos-receipt * { box-sizing: border-box; margin: 0; padding: 0; color: #000; }
.pos-center { text-align: center; }
.pos-shop { font-size: 18px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; line-height: 1.2; }
.pos-muted { font-size: 11px; }
.pos-title { font-weight: 700; font-size: 13px; letter-spacing: 1px; margin: 8px 0 2px; }
.pos-hr { border: 0; border-top: 1.5px dashed #000; margin: 6px 0; }
.pos-row { display: flex; justify-content: space-between; gap: 8px; }
.pos-line { margin: 1px 0; }
.pos-grid { display: grid; grid-template-columns: 1fr 12mm 20mm; column-gap: 4px; }
.pos-grid > :nth-child(3n+2) { text-align: center; }
.pos-grid > :nth-child(3n) { text-align: right; font-variant-numeric: tabular-nums; }
.pos-head { font-weight: 700; font-size: 11.5px; }
.pos-head > span { padding: 1px 0; }
.pos-item { padding: 5px 0; }
.pos-item + .pos-item { border-top: 1px dashed #000; }
.pos-name { font-weight: 700; text-transform: uppercase; word-break: break-word; }
.pos-net { display: flex; justify-content: space-between; align-items: baseline; font-size: 15px; font-weight: 700; padding: 2px 0; }
.pos-saved { border: 1.5px dashed #000; border-radius: 4px; text-align: center; font-weight: 700; padding: 5px; margin: 6px 0; font-size: 12px; }
.pos-words { font-size: 11px; }
.pos-bold { font-weight: 700; }
.pos-small { font-size: 11px; line-height: 1.4; }
.pos-rev-tag { display: inline-block; border: 1.5px solid #000; border-radius: 3px; padding: 0 5px; font-weight: 700; font-size: 11px; letter-spacing: .5px; margin-top: 3px; }
.pos-rev { padding: 4px 0; }
.pos-rev + .pos-rev { border-top: 1px dashed #000; }
.pos-rev-chg { display: flex; justify-content: space-between; gap: 6px; font-size: 11px; }
.pos-rev-chg > span:first-child { text-transform: uppercase; word-break: break-word; }
.pos-barcode { display: block; margin: 8px auto 0; max-width: 100%; height: 40px; }
`;

/** Rupee amount without the symbol, to keep receipt columns narrow. */
function amt(n: number | string): string {
  return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function twoDigits(n: number): string {
  return n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ' ' + ONES[n % 10] : ''}`;
}
/** Indian numbering: 1,23,456 → "One Lakh Twenty Three Thousand Four Hundred Fifty Six" */
function numberToWords(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 1e7); num %= 1e7;
  const lakh = Math.floor(num / 1e5); num %= 1e5;
  const thousand = Math.floor(num / 1e3); num %= 1e3;
  const hundred = Math.floor(num / 100); num %= 100;
  if (crore) parts.push(`${numberToWords(crore)} Crore`);
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`);
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`);
  if (hundred) parts.push(`${ONES[hundred]} Hundred`);
  if (num) parts.push(twoDigits(num));
  return parts.join(' ');
}
function rupeesInWords(n: number): string {
  const rupees = Math.floor(n);
  const paise = Math.round((n - rupees) * 100);
  return `Rupees ${numberToWords(rupees)}${paise ? ` and ${twoDigits(paise)} Paise` : ''} Only`;
}

interface PosReceiptProps {
  sale: InvoiceSale;
  shop: InvoiceShop | null;
  /** Bill revisions (oldest first) — printed so the customer sees what changed and any refund */
  edits?: InvoiceEdit[];
}

function fmtStamp(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const PosReceipt = forwardRef<HTMLDivElement, PosReceiptProps>(function PosReceipt({ sale, shop, edits = [] }, ref) {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const totalQty = items.reduce((s, i) => s + Number(i.qty || 0), 0);
  const discount = Number(sale.discount) || 0;
  const stitching = Number(sale.stitching_charges) || 0;
  const barcodeRef = useRef<SVGSVGElement>(null);

  // Render the invoice barcode into the SVG so it's already in the DOM when printed
  useEffect(() => {
    let cancelled = false;
    import('jsbarcode').then(({ default: JsBarcode }) => {
      if (cancelled || !barcodeRef.current || !sale.invoice_no) return;
      try {
        JsBarcode(barcodeRef.current, sale.invoice_no, {
          format: 'CODE128', width: 1.3, height: 36, displayValue: false, margin: 0,
        });
      } catch { /* invalid barcode chars — leave blank */ }
    });
    return () => { cancelled = true; };
  }, [sale.invoice_no]);

  return (
    <div ref={ref} className="pos-receipt">
      <div className="pos-center">
        <p className="pos-shop">{shop?.name || 'Tulshi Fashion'}</p>
        <p className="pos-title">TAX INVOICE</p>
        {shop?.phone && <p className="pos-muted">Store Contact Number : +{shop.phone_code || '91'} {shop.phone}</p>}
        {shop?.address && <p className="pos-muted" style={{ whiteSpace: 'pre-line' }}>{shop.address}</p>}
        {shop?.gstin && <p className="pos-muted">GSTIN : {shop.gstin}</p>}
      </div>

      <hr className="pos-hr" />
      <div className="pos-row pos-line">
        <span>Date &amp; Time : {formatDate(sale.date)}{sale.time ? ` ${sale.time.slice(0, 8)}` : ''}</span>
      </div>
      <p className="pos-line">Bill : <span className="pos-bold">{sale.invoice_no}</span></p>
      <p className="pos-line">Payment : {sale.payment_method}</p>
      {edits.length > 0 && (
        <p className="pos-line"><span className="pos-rev-tag">REVISED BILL{edits.length > 1 ? ` ×${edits.length}` : ''}</span></p>
      )}
      <hr className="pos-hr" />
      <p className="pos-line">Customer : {sale.customer_name || 'Walk-in'}</p>
      {sale.customer_phone && <p className="pos-line">Mobile No : {sale.customer_phone}</p>}

      <hr className="pos-hr" />
      <div className="pos-grid pos-head">
        <span>Description</span><span>QTY</span><span>Unit Amt</span>
        <span>Item Code</span><span /><span>Total Amt</span>
      </div>
      <hr className="pos-hr" />

      {items.map((item, i) => (
        <div key={i} className="pos-grid pos-item">
          <span className="pos-name">{item.name}{item.size ? ` (${item.size})` : ''}</span>
          <span>{item.qty} PC</span>
          <span>₹{amt(item.price)}</span>
          <span className="pos-code">{item.barcode || item.sku || '—'}</span>
          <span />
          <span className="pos-bold">₹{amt(Number(item.price) * Number(item.qty))}</span>
          {(item.sku && item.barcode) || item.stitching ? (
            <>
              <span className="pos-code">{[item.barcode ? item.sku : null, item.stitching ? 'Stitching' : null].filter(Boolean).join(' · ')}</span>
              <span /><span />
            </>
          ) : null}
        </div>
      ))}

      <hr className="pos-hr" />
      <div className="pos-row pos-bold"><span>Items : {items.length}</span><span>Total Qty : {totalQty}</span></div>
      <hr className="pos-hr" />

      <div className="pos-row"><span>Gross Amount</span><span className="pos-num">{amt(Number(sale.subtotal) - stitching)}</span></div>
      {stitching > 0 && <div className="pos-row"><span>Stitching Charges</span><span className="pos-num">{amt(stitching)}</span></div>}
      {discount > 0 && <div className="pos-row"><span>Discount</span><span className="pos-num">-{amt(discount)}</span></div>}

      <hr className="pos-hr" />
      <div className="pos-net"><span>Net Payable</span><span>₹{amt(sale.total)}</span></div>
      <hr className="pos-hr" />
      <p className="pos-words">{rupeesInWords(Number(sale.total) || 0)}</p>

      <hr className="pos-hr" />
      <div className="pos-row"><span>{edits.length > 0 ? 'Net Paid' : `Paid (${sale.payment_method})`}</span><span className="pos-num">{amt(sale.amount_paid)}</span></div>
      {Number(sale.amount_due) > 0 && (
        <div className="pos-row pos-bold"><span>Balance Due</span><span className="pos-num">{amt(sale.amount_due)}</span></div>
      )}

      {edits.length > 0 && (
        <>
          <hr className="pos-hr" />
          <p className="pos-bold pos-center">BILL REVISIONS</p>
          {edits.map((e, idx) => (
            <div key={e.id} className="pos-rev">
              <p className="pos-bold" style={{ fontSize: 11 }}>Rev {idx + 1} : {fmtStamp(e.created_at)}</p>
              {(e.changes || []).map((c, i) => {
                const label = c.from_qty === 0 ? `+ ${c.to_qty} PC`
                  : c.to_qty === 0 ? 'REMOVED'
                  : c.from_qty !== c.to_qty ? `QTY ${c.from_qty}→${c.to_qty}`
                  : c.stitching ? '+ STITCHING' : '- STITCHING';
                const value = Number(c.price) * (c.to_qty - c.from_qty);
                return (
                  <div key={i} className="pos-rev-chg">
                    <span>{c.name}{c.size ? ` (${c.size})` : ''} {label}</span>
                    {value !== 0 && <span className="pos-num">{value > 0 ? '+' : '-'}{amt(Math.abs(value))}</span>}
                  </div>
                );
              })}
              <div className="pos-row" style={{ fontSize: 11 }}><span>Total</span><span className="pos-num">{amt(e.total_before)} → {amt(e.total_after)}</span></div>
              {Number(e.refunded) > 0 && (
                <div className="pos-row pos-bold" style={{ fontSize: 11.5 }}><span>Refunded{e.refund_method ? ` (${e.refund_method})` : ''}</span><span className="pos-num">-{amt(e.refunded)}</span></div>
              )}
              {Number(e.collected) > 0 && (
                <div className="pos-row pos-bold" style={{ fontSize: 11.5 }}><span>Collected{e.collect_method ? ` (${e.collect_method})` : ''}</span><span className="pos-num">+{amt(e.collected)}</span></div>
              )}
            </div>
          ))}
        </>
      )}

      {discount > 0 && <div className="pos-saved">You saved ₹{amt(discount)} on this bill!</div>}

      <hr className="pos-hr" />
      <div className="pos-center pos-small">
        <p className="pos-bold" style={{ fontSize: 12 }}>Thank you for shopping with us!</p>
      </div>

      <svg ref={barcodeRef} className="pos-barcode" />
      <p className="pos-center pos-small">{sale.invoice_no}</p>
      <p className="pos-center pos-small">Please visit again</p>
    </div>
  );
});

export default PosReceipt;

/** Print a rendered receipt on its own page sized for an 80mm thermal roll. */
export function printPosReceipt(receiptEl: HTMLElement, title = 'POS Bill'): void {
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  Object.assign(iframe.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) { iframe.remove(); return; }

  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${title.replace(/</g, '&lt;')}</title>
<style>
  @page { size: 80mm auto; margin: 0; }
  html, body { margin: 0; padding: 0; background: #fff; }
  ${POS_RECEIPT_CSS}
</style></head><body>${receiptEl.outerHTML}</body></html>`);
  doc.close();

  const cleanup = () => setTimeout(() => iframe.remove(), 500);
  win.addEventListener('afterprint', cleanup, { once: true });
  // Give the iframe a frame to lay out before opening the print dialog.
  setTimeout(() => {
    win.focus();
    win.print();
    // Fallback for browsers that don't fire afterprint on iframes.
    setTimeout(cleanup, 60_000);
  }, 100);
}

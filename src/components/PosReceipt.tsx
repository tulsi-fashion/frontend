import { forwardRef } from 'react';
import { formatDate } from '../lib/utils';
import type { InvoiceSale, InvoiceShop } from './InvoiceBody';

/**
 * Plain CSS (no Tailwind) so the exact same markup renders identically
 * in the on-screen preview and inside the print iframe.
 */
export const POS_RECEIPT_CSS = `
.pos-receipt { width: 72mm; margin: 0 auto; padding: 4mm 2mm; background: #fff; color: #000;
  font-family: 'Courier New', ui-monospace, monospace; font-size: 12px; line-height: 1.35; }
.pos-receipt * { box-sizing: border-box; margin: 0; padding: 0; }
.pos-center { text-align: center; }
.pos-shop { font-size: 16px; font-weight: 700; letter-spacing: .5px; }
.pos-muted { font-size: 11px; }
.pos-title { font-weight: 700; font-size: 13px; letter-spacing: 2px; margin: 4px 0; }
.pos-hr { border: 0; border-top: 1px dashed #000; margin: 6px 0; }
.pos-row { display: flex; justify-content: space-between; gap: 8px; }
.pos-row > :last-child { text-align: right; }
.pos-table { width: 100%; border-collapse: collapse; }
.pos-table th { font-weight: 700; text-align: right; padding-bottom: 3px; border-bottom: 1px dashed #000; }
.pos-table th:first-child, .pos-table td:first-child { text-align: left; }
.pos-table td { text-align: right; vertical-align: top; padding-top: 3px; }
.pos-item-name { word-break: break-word; }
.pos-item-size { font-size: 10px; }
.pos-total { font-size: 15px; font-weight: 700; }
.pos-bold { font-weight: 700; }
`;

/** Rupee amount without the symbol, to keep receipt columns narrow. */
function amt(n: number | string): string {
  return Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

interface PosReceiptProps {
  sale: InvoiceSale;
  shop: InvoiceShop | null;
}

const PosReceipt = forwardRef<HTMLDivElement, PosReceiptProps>(function PosReceipt({ sale, shop }, ref) {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const totalQty = items.reduce((s, i) => s + Number(i.qty || 0), 0);

  return (
    <div ref={ref} className="pos-receipt">
      <div className="pos-center">
        <p className="pos-shop">{shop?.name || 'Tulshi Fashion'}</p>
        {shop?.address && <p className="pos-muted" style={{ whiteSpace: 'pre-line' }}>{shop.address}</p>}
        {shop?.phone && <p className="pos-muted">Ph: +{shop.phone_code || '91'} {shop.phone}</p>}
        {shop?.gstin && <p className="pos-muted">GSTIN: {shop.gstin}</p>}
        <p className="pos-title">TAX INVOICE</p>
      </div>

      <hr className="pos-hr" />
      <div className="pos-row"><span>Bill No:</span><span className="pos-bold">{sale.invoice_no}</span></div>
      <div className="pos-row">
        <span>Date:</span>
        <span>{formatDate(sale.date)}{sale.time ? ` ${sale.time.slice(0, 5)}` : ''}</span>
      </div>
      <div className="pos-row"><span>Customer:</span><span>{sale.customer_name || 'Walk-in'}</span></div>
      {sale.customer_phone && <div className="pos-row"><span>Phone:</span><span>{sale.customer_phone}</span></div>}
      <hr className="pos-hr" />

      <table className="pos-table">
        <thead>
          <tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amt</th></tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={i}>
              <td>
                <div className="pos-item-name">{item.name}</div>
                {item.size && <div className="pos-item-size">Size: {item.size}</div>}
              </td>
              <td>{item.qty}</td>
              <td>{amt(item.price)}</td>
              <td>{amt(Number(item.price) * Number(item.qty))}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <hr className="pos-hr" />
      <div className="pos-row"><span>Items / Qty</span><span>{items.length} / {totalQty}</span></div>
      <div className="pos-row"><span>Subtotal</span><span>{amt(sale.subtotal)}</span></div>
      {Number(sale.discount) > 0 && <div className="pos-row"><span>Discount</span><span>-{amt(sale.discount)}</span></div>}
      <hr className="pos-hr" />
      <div className="pos-row pos-total"><span>TOTAL</span><span>₹{amt(sale.total)}</span></div>
      <hr className="pos-hr" />
      <div className="pos-row"><span>Paid ({sale.payment_method})</span><span>{amt(sale.amount_paid)}</span></div>
      {Number(sale.amount_due) > 0 && (
        <div className="pos-row pos-bold"><span>Balance Due</span><span>{amt(sale.amount_due)}</span></div>
      )}

      <hr className="pos-hr" />
      <div className="pos-center">
        <p className="pos-bold">Thank you for shopping with us!</p>
        <p className="pos-muted">Please visit again</p>
      </div>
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

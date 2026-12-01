import { money, formatDate } from '../lib/utils';

export interface InvoiceItem { name: string; sku: string; size: string; qty: number; price: number; barcode?: string; stitching?: boolean; }
export interface InvoiceSettlement { id: string; amount: number; date: string; created_at: string; notes?: string; }
export interface InvoiceEditChange { name: string; size: string; price: number; from_qty: number; to_qty: number; stitching?: boolean; }
/** One revision of the bill (from sale_edits). `reason` is only sent to shop staff, never on the public link. */
export interface InvoiceEdit {
  id: string; created_at: string; changes: InvoiceEditChange[];
  total_before: number; total_after: number; paid_before: number; paid_after: number;
  collected: number; collect_method?: string | null; refunded: number; refund_method?: string | null;
  reason?: string | null;
}
export interface InvoiceSale {
  invoice_no: string;
  customer_name: string;
  customer_phone?: string;
  subtotal: number;
  discount: number;
  stitching_charges?: number;
  total: number;
  amount_paid: number;
  amount_due: number;
  payment_method: string;
  payment_status: 'paid' | 'partial' | 'due';
  date: string;
  time?: string;
  items: InvoiceItem[];
  edit_count?: number;
}
export interface InvoiceShop {
  name: string;
  phone?: string;
  phone_code?: string;
  address?: string;
  gstin?: string;
}

function fmtDateTime(iso: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function describeChange(c: InvoiceEditChange): { text: string; tone: string } {
  if (c.from_qty === 0) return { text: `added × ${c.to_qty} @ ${money(c.price)}`, tone: 'text-[#16804a]' };
  if (c.to_qty === 0) return { text: `removed (${c.from_qty} pc${c.from_qty > 1 ? 's' : ''}, ${money(c.price * c.from_qty)})`, tone: 'text-[#b32642]' };
  if (c.to_qty < c.from_qty) return { text: `qty reduced ${c.from_qty} → ${c.to_qty} (− ${money(c.price * (c.from_qty - c.to_qty))})`, tone: 'text-[#9a5f10]' };
  if (c.to_qty > c.from_qty) return { text: `qty increased ${c.from_qty} → ${c.to_qty} (+ ${money(c.price * (c.to_qty - c.from_qty))})`, tone: 'text-[#3479e6]' };
  return { text: `stitching ${c.stitching ? 'added' : 'removed'}`, tone: 'text-[#6b3fc4]' };
}

const r2 = (n: number) => Math.round(n * 100) / 100;

type TimelineRow =
  | { kind: 'paid'; key: string; at: string; label: string; amount: number; due: number }
  | { kind: 'revised'; key: string; at: string; label: string; from: number; to: number; due: number }
  | { kind: 'refund'; key: string; at: string; label: string; amount: number; due: number };

export default function InvoiceBody({
  sale, shop, settlements, edits = [], showEditReason = false,
}: {
  sale: InvoiceSale;
  shop: InvoiceShop | null;
  settlements: InvoiceSettlement[];
  edits?: InvoiceEdit[];
  /** Staff view only — the edit reason is internal */
  showEditReason?: boolean;
}) {
  const items = Array.isArray(sale.items) ? sale.items : [];
  const statusColor =
    sale.payment_status === 'paid'
      ? { bg: 'bg-[#e6f5eb]', text: 'text-[#16804a]' }
      : sale.payment_status === 'partial'
        ? { bg: 'bg-[#fef3cd]', text: 'text-[#8a6d1e]' }
        : { bg: 'bg-[#fff0f1]', text: 'text-[#b32642]' };

  const totalSettled = settlements.reduce((s, x) => s + x.amount, 0);
  const totalRefunded = edits.reduce((s, e) => s + Number(e.refunded || 0), 0);
  // amount_paid is net of refunds, so add them back to get what was paid at the counter
  const paidAtSale = Math.max(0, r2(Number(sale.amount_paid) - totalSettled + totalRefunded));

  // ── Payment timeline: sale → payments / revisions / refunds, with running balance ──
  const originalTotal = edits.length ? Number(edits[0].total_before) : Number(sale.total);
  const events = [
    ...settlements.map(st => ({ t: new Date(st.created_at).getTime(), order: 1, st, ed: null as InvoiceEdit | null })),
    ...edits.map(ed => ({ t: new Date(ed.created_at).getTime(), order: 0, st: null as InvoiceSettlement | null, ed })),
  ].sort((a, b) => a.t - b.t || a.order - b.order);
  const timeline: TimelineRow[] = [];
  let runTotal = originalTotal;
  let runPaid = paidAtSale;
  const runDue = () => Math.max(0, r2(runTotal - runPaid));
  timeline.push({
    kind: 'paid', key: 'sale', at: `${formatDate(sale.date)}${sale.time ? ` · ${sale.time.slice(0, 5)}` : ''}`,
    label: `${sale.payment_method || '—'} — initial payment at sale`, amount: paidAtSale, due: runDue(),
  });
  for (const ev of events) {
    if (ev.st) {
      runPaid += ev.st.amount;
      timeline.push({ kind: 'paid', key: ev.st.id, at: fmtDateTime(ev.st.created_at), label: ev.st.notes || 'Due payment received', amount: ev.st.amount, due: runDue() });
    } else if (ev.ed) {
      const e = ev.ed;
      runTotal = Number(e.total_after);
      timeline.push({
        kind: 'revised', key: `${e.id}-r`, at: fmtDateTime(e.created_at), label: `Bill revised (revision ${edits.indexOf(e) + 1})`,
        from: Number(e.total_before), to: runTotal, due: runDue(),
      });
      if (Number(e.refunded) > 0) {
        runPaid -= Number(e.refunded);
        timeline.push({
          kind: 'refund', key: `${e.id}-f`, at: fmtDateTime(e.created_at),
          label: `Returned to customer${e.refund_method ? ` (${e.refund_method})` : ''}`, amount: Number(e.refunded), due: runDue(),
        });
      }
    }
  }

  return (
    <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm print:shadow-none print:border-0 print:rounded-none">
      <div className="px-10 pt-10 pb-8">
        {/* Top: BILL FROM / Logo */}
        <div className="flex items-start justify-between gap-6 flex-wrap">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#20283b] tracking-wide">BILL FROM:</p>
            <p className="text-sm font-semibold text-[#20283b] mt-1">{shop?.name || 'Tulshi Fashion'}</p>
            {shop?.address && (
              <p className="text-sm text-[#20283b] mt-0.5 whitespace-pre-line leading-relaxed">{shop.address}</p>
            )}
            {shop?.phone && <p className="text-sm text-[#20283b] mt-0.5">+{shop.phone_code || '91'} {shop.phone}</p>}
            {shop?.gstin && <p className="text-xs text-[#798397] mt-0.5">GSTIN: {shop.gstin}</p>}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt={shop?.name || 'Tulshi Fashion'} className="w-28 h-28 object-contain" />
        </div>

        <div className="h-px bg-[#eef1f6] my-8" />

        {/* BILL TO + Meta */}
        <div className="flex items-start justify-between gap-6 flex-wrap">
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#20283b] tracking-wide">BILL TO:</p>
            <p className="text-sm font-semibold text-[#20283b] mt-1">{sale.customer_name || 'Walk-in Customer'}</p>
            {sale.customer_phone && <p className="text-sm text-[#20283b] mt-0.5">+91 {sale.customer_phone}</p>}
          </div>

          <div className="min-w-64">
            <table className="text-sm">
              <tbody>
                <tr>
                  <td className="pr-6 py-0.5 text-xs font-bold text-[#798397] uppercase tracking-wide">INVOICE #</td>
                  <td className="py-0.5 text-right font-semibold text-[#20283b]">{sale.invoice_no}</td>
                </tr>
                <tr>
                  <td className="pr-6 py-0.5 text-xs font-bold text-[#798397] uppercase tracking-wide">INVOICE DATE</td>
                  <td className="py-0.5 text-right font-semibold text-[#20283b]">{formatDate(sale.date)}</td>
                </tr>
                <tr>
                  <td className="pr-6 pt-1 text-xs font-bold text-[#798397] uppercase tracking-wide">AMOUNT {Number(sale.amount_due) > 0 ? 'DUE' : 'PAID'}</td>
                  <td className={`pt-1 text-right font-black tabular-nums ${Number(sale.amount_due) > 0 ? 'text-[#b32642]' : 'text-[#16804a]'}`}>
                    {money(Number(sale.amount_due) > 0 ? sale.amount_due : sale.total)}
                  </td>
                </tr>
                <tr>
                  <td className="pr-6 pt-1" />
                  <td className="pt-1 text-right">
                    <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide ${statusColor.bg} ${statusColor.text}`}>
                      {sale.payment_status}
                    </span>
                    {edits.length > 0 && (
                      <span className="ml-1.5 inline-block px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wide bg-[#fff6e8] text-[#9a5f10]">
                        Revised
                      </span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Items */}
        <div className="mt-8 overflow-hidden rounded-md">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="bg-[#20283b] text-white">
                <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide">Item</th>
                <th className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide">Description</th>
                <th className="px-3 py-2.5 text-center text-xs font-bold uppercase tracking-wide w-20">Quantity</th>
                <th className="px-3 py-2.5 text-right text-xs font-bold uppercase tracking-wide w-28">Unit Cost</th>
                <th className="px-3 py-2.5 text-right text-xs font-bold uppercase tracking-wide w-28">Line Total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={i} className="border-b border-[#eef1f6]">
                  <td className="px-3 py-3 font-semibold text-[#20283b] align-top">{it.name}</td>
                  <td className="px-3 py-3 text-[#798397] align-top">
                    {[it.size ? `Size ${it.size}` : null, it.sku].filter(Boolean).join(' · ')}
                  </td>
                  <td className="px-3 py-3 text-center tabular-nums align-top">{it.qty}</td>
                  <td className="px-3 py-3 text-right tabular-nums align-top">{money(it.price)}</td>
                  <td className="px-3 py-3 text-right font-bold text-[#20283b] tabular-nums align-top">{money(Number(it.price) * Number(it.qty))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Notes + Totals */}
        <div className="mt-8 grid gap-6 md:grid-cols-[1fr_auto]">
          <div>
            <p className="text-[11px] font-bold text-[#20283b] tracking-wide">NOTES / MEMO</p>
            <p className="text-sm text-[#798397] mt-1">Thank you for shopping with us. Items once sold are not returnable.</p>
          </div>

          <div className="min-w-64">
            <table className="w-full text-sm">
              <tbody>
                {Number(sale.stitching_charges) > 0 && (
                  <tr>
                    <td className="py-1 text-xs font-bold text-[#798397] uppercase tracking-wide">STITCHING</td>
                    <td className="py-1 text-right font-semibold text-[#20283b] tabular-nums">{money(Number(sale.stitching_charges))}</td>
                  </tr>
                )}
                <tr>
                  <td className="py-1 text-xs font-bold text-[#798397] uppercase tracking-wide">SUBTOTAL</td>
                  <td className="py-1 text-right font-semibold text-[#20283b] tabular-nums">{money(sale.subtotal)}</td>
                </tr>
                {Number(sale.discount) > 0 && (
                  <tr>
                    <td className="py-1 text-xs font-bold text-[#798397] uppercase tracking-wide">DISCOUNT</td>
                    <td className="py-1 text-right font-semibold text-[#b32642] tabular-nums">− {money(sale.discount)}</td>
                  </tr>
                )}
                <tr className="border-t border-[#20283b]">
                  <td className="pt-2 text-sm font-black text-[#20283b] uppercase tracking-wide">TOTAL</td>
                  <td className="pt-2 text-right text-base font-black text-[#20283b] tabular-nums">{money(sale.total)}</td>
                </tr>
                <tr>
                  <td className="pt-2 text-xs font-bold text-[#798397] uppercase tracking-wide">PAID</td>
                  <td className="pt-2 text-right font-semibold text-[#16804a] tabular-nums">{money(sale.amount_paid)}</td>
                </tr>
                {Number(sale.amount_due) > 0 && (
                  <tr>
                    <td className="py-1 text-xs font-bold text-[#b32642] uppercase tracking-wide">DUE</td>
                    <td className="py-1 text-right font-black text-[#b32642] tabular-nums">{money(sale.amount_due)}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bill revisions */}
        {edits.length > 0 && (
          <div className="mt-10">
            <p className="text-[11px] font-bold text-[#20283b] tracking-wide mb-2">BILL REVISED{edits.length > 1 ? ` (${edits.length} TIMES)` : ''}</p>
            <div className="space-y-2.5">
              {edits.map((e, idx) => {
                const diff = r2(Number(e.total_after) - Number(e.total_before));
                const dueAfter = Math.max(0, r2(Number(e.total_after) - Number(e.paid_after)));
                return (
                  <div key={e.id} className="border border-[#f3d9ae] bg-[#fffbf4] rounded-md p-3 text-xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-bold text-[#9a5f10]">Revision {idx + 1} · {fmtDateTime(e.created_at)}</span>
                      <span className="tabular-nums text-[#798397]">
                        Total <span className="line-through">{money(e.total_before)}</span> → <span className="font-bold text-[#20283b]">{money(e.total_after)}</span>
                        {diff !== 0 && <span className={`ml-1 font-bold ${diff < 0 ? 'text-[#16804a]' : 'text-[#b32642]'}`}>({diff < 0 ? '−' : '+'}{money(Math.abs(diff))})</span>}
                      </span>
                    </div>
                    {showEditReason && e.reason && <p className="mt-1 text-[#798397] italic print:hidden">Reason: {e.reason}</p>}
                    {!e.changes?.length && diff !== 0 && (
                      <p className="mt-2 text-[#20283b]">Items / discount updated.</p>
                    )}
                    {e.changes?.length > 0 && (
                      <ul className="mt-2 space-y-0.5">
                        {e.changes.map((c, i) => {
                          const d = describeChange(c);
                          return (
                            <li key={i} className="text-[#20283b]">
                              <span className="font-semibold">{c.name}</span>{c.size ? <span className="text-[#798397]"> · Size {c.size}</span> : null} — <span className={`font-semibold ${d.tone}`}>{d.text}</span>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <div className="mt-2 pt-2 border-t border-[#f3d9ae] flex flex-wrap gap-x-4 gap-y-1 font-semibold">
                      <span className="text-[#798397]">Paid before: <span className="text-[#20283b] tabular-nums">{money(e.paid_before)}</span></span>
                      {Number(e.refunded) > 0 && (
                        <span className="text-[#9a5f10]">Returned to customer: <span className="tabular-nums">{money(e.refunded)}</span>{e.refund_method ? ` (${e.refund_method})` : ''}</span>
                      )}
                      {Number(e.collected) > 0 && (
                        <span className="text-[#16804a]">Paid by customer: <span className="tabular-nums">{money(e.collected)}</span>{e.collect_method ? ` (${e.collect_method})` : ''}</span>
                      )}
                      <span className={dueAfter > 0 ? 'text-[#b32642]' : 'text-[#16804a]'}>
                        {dueAfter > 0 ? <>Balance due: <span className="tabular-nums">{money(dueAfter)}</span></> : 'Nothing due'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Payment History */}
        <div className="mt-10">
          <p className="text-[11px] font-bold text-[#20283b] tracking-wide mb-2">PAYMENT HISTORY</p>
          <div className="border border-[#eef1f6] rounded-md overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#f5f7fb]">
                  <th className="px-3 py-2 text-left font-bold text-[#798397] uppercase tracking-wide">Date / Time</th>
                  <th className="px-3 py-2 text-left font-bold text-[#798397] uppercase tracking-wide">Method / Note</th>
                  <th className="px-3 py-2 text-right font-bold text-[#798397] uppercase tracking-wide">Amount</th>
                  <th className="px-3 py-2 text-right font-bold text-[#798397] uppercase tracking-wide">Balance After</th>
                </tr>
              </thead>
              <tbody>
                {timeline.map((r, idx) => (
                  <tr key={r.key} className={`border-t border-[#eef1f6] ${r.kind === 'revised' ? 'bg-[#fffbf4]' : r.kind === 'refund' ? 'bg-[#fff6e8]' : idx > 0 ? 'bg-[#f9fafb]' : ''}`}>
                    <td className="px-3 py-2 text-[#798397] whitespace-nowrap">{r.at}</td>
                    <td className={`px-3 py-2 ${r.kind === 'paid' ? 'text-[#20283b]' : 'text-[#9a5f10] font-semibold'}`}>{r.label}</td>
                    <td className="px-3 py-2 text-right font-bold tabular-nums whitespace-nowrap">
                      {r.kind === 'paid' && <span className="text-[#16804a]">+{money(r.amount)}</span>}
                      {r.kind === 'refund' && <span className="text-[#9a5f10]">−{money(r.amount)}</span>}
                      {r.kind === 'revised' && <span className="text-[#20283b] font-semibold">Total {money(r.from)} → {money(r.to)}</span>}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-[#20283b] tabular-nums">{money(r.due)}</td>
                  </tr>
                ))}
                {settlements.length === 0 && edits.length === 0 && Number(sale.amount_due) === 0 && (
                  <tr className="border-t border-[#eef1f6]">
                    <td colSpan={4} className="px-3 py-2 text-center text-[11px] text-[#16804a] font-semibold">
                      Bill fully paid at sale — no further payments needed.
                    </td>
                  </tr>
                )}
                {settlements.length === 0 && Number(sale.amount_due) > 0 && (
                  <tr className="border-t border-[#eef1f6]">
                    <td colSpan={4} className="px-3 py-2 text-center text-[11px] text-[#b32642] font-semibold">
                      Amount due remaining. No further payments recorded yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="px-10 py-6 border-t border-[#eef1f6] text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="" className="w-7 h-7 mx-auto opacity-70 object-contain" />
        <p className="text-[11px] text-[#798397] mt-2">Invoice powered by {shop?.name || 'Tulshi Fashion'} POS</p>
      </div>
    </div>
  );
}

'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Printer, Link2, MessageCircle, Scissors, ReceiptText, Pencil } from 'lucide-react';
import Modal from '../../../../components/ui/Modal';
import PosReceipt, { POS_RECEIPT_CSS, printPosReceipt } from '../../../../components/PosReceipt';
import { api } from '../../../../lib/api';
import { money, formatDate } from '../../../../lib/utils';
import { Sale, Shop, MEASUREMENT_FIELDS } from '../../../../types';
import { showToast } from '../../../../components/ui/Toast';
import TopBar from '../../../../components/layout/TopBar';
import InvoiceBody, { InvoiceSettlement as Settlement, InvoiceEdit } from '../../../../components/InvoiceBody';

export default function BillDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [sale, setSale] = useState<Sale | null>(null);
  const [shop, setShop] = useState<Shop | null>(null);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [edits, setEdits] = useState<InvoiceEdit[]>([]);
  const [loading, setLoading] = useState(true);
  const [posOpen, setPosOpen] = useState(false);
  const posReceiptRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      try {
        const res = await api.get(`/api/sales/${id}`);
        const s: Sale | undefined = res?.success?.data?.sale;
        const sh: Shop | undefined = res?.success?.data?.shop;
        const sl: Settlement[] = res?.success?.data?.settlements || [];
        if (!s?.id) {
          showToast('Bill not found', 'error');
          router.replace('/bills');
          return;
        }
        setSale(s);
        setShop(sh || null);
        setSettlements(Array.isArray(sl) ? sl : []);
        const ed = res?.success?.data?.edits;
        setEdits(Array.isArray(ed) ? ed : []);
      } catch {
        showToast('Failed to load bill', 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, router]);

  function sendWhatsApp() {
    if (!sale) return;
    const phone = sale.customer_phone?.replace(/\D/g, '');
    if (!phone) { showToast('No phone number on this bill', 'error'); return; }
    if (!sale.customer_id) { showToast('Customer link unavailable for this bill', 'error'); return; }
    const link = `${window.location.origin}/invoice/${encodeURIComponent(sale.invoice_no)}/${sale.customer_id}`;
    const msg =
`*${shop?.name || 'Tulshi Fashion'}*
━━━━━━━━━━━━━━━━
Hi ${sale.customer_name || 'there'}

*Date:* ${formatDate(sale.date)}
*Invoice:* ${sale.invoice_no}

*View your bill:*
${link}

━━━━━━━━━━━━━━━━
We truly appreciate your visit! Thank You!`;
    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  }

  if (loading || !sale) {
    return (
      <div>
        <TopBar title="Bill Details" />
        <div className="p-6 space-y-4">
          <div className="h-32 bg-[#f5f7fb] rounded-xl animate-pulse" />
          <div className="h-96 bg-[#f5f7fb] rounded-xl animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div>
      <TopBar title={`Invoice ${sale.invoice_no}`} />

      <div className="p-6 space-y-5 max-w-4xl mx-auto">
        {/* Toolbar — hidden on print */}
        <div className="flex items-center justify-between gap-3 flex-wrap print:hidden">
          <Link href="/bills" className="flex items-center gap-1.5 text-sm font-semibold text-[#798397] hover:text-[#20283b] transition-colors">
            <ArrowLeft className="w-4 h-4" /> Back to Bill History
          </Link>
          <div className="flex gap-2 flex-wrap">
            {sale.customer_id && (
              <a
                href={`/invoice/${encodeURIComponent(sale.invoice_no)}/${sale.customer_id}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#3479e6] hover:bg-[#2a65c4] text-white text-sm font-semibold rounded-lg transition-colors"
              >
                <Link2 className="w-4 h-4" /> Public Link
              </a>
            )}
            <button
              onClick={sendWhatsApp}
              disabled={!sale.customer_phone}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#25d366] hover:bg-[#1ebe59] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold rounded-lg transition-colors"
            >
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </button>
            <button
              onClick={() => setPosOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#c27a1a]/10 hover:bg-[#c27a1a] border border-[#c27a1a]/30 hover:border-[#c27a1a] text-[#9a5f10] hover:text-white text-sm font-semibold rounded-lg transition-all duration-150 active:scale-95"
            >
              <ReceiptText className="w-4 h-4" /> POS Bill
            </button>
            <Link
              href={`/bills/${sale.id}/edit`}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#237a59] hover:bg-[#1d6649] text-white text-sm font-semibold rounded-lg transition-all duration-150 active:scale-95"
            >
              <Pencil className="w-4 h-4" /> Edit Bill
            </Link>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-[#e5e9f0] hover:bg-[#f5f7fb] text-[#20283b] text-sm font-semibold rounded-lg transition-colors"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
          </div>
        </div>

        <InvoiceBody sale={sale as any} shop={shop as any} settlements={settlements} edits={edits} showEditReason />

        {sale.stitchings && sale.stitchings.length > 0 && (
          <div className="bg-white rounded-xl border border-[#e4dcf7] shadow-sm p-5 tf-fade-in">
            <h3 className="text-sm font-bold text-[#20283b] flex items-center gap-2 mb-3">
              <Scissors className="w-4 h-4 text-[#7c4ddb]" /> Stitching Measurements <span className="font-normal text-[#798397]">(inches)</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-[#798397] border-b border-[#eef1f6]">
                    <th className="py-2 pr-3 font-semibold">Item</th>
                    <th className="py-2 pr-3 font-semibold">Label</th>
                    {MEASUREMENT_FIELDS.map(f => <th key={f.key} className="py-2 pr-3 font-semibold text-right whitespace-nowrap">{f.label}</th>)}
                    <th className="py-2 pr-3 font-semibold text-right">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {sale.stitchings.map(s => (
                    <tr key={s.id} className="border-b last:border-b-0 border-[#eef1f6] align-top">
                      <td className="py-2 pr-3 text-[#20283b]">
                        <span className="font-semibold">{s.product_name}</span>
                        <span className="text-[#798397]"> · {s.size} · Pc {s.piece_no}</span>
                        {s.notes && <p className="text-[#798397] mt-0.5">{s.notes}</p>}
                      </td>
                      <td className="py-2 pr-3 font-semibold text-[#6b3fc4]">{s.label}</td>
                      {MEASUREMENT_FIELDS.map(f => (
                        <td key={f.key} className="py-2 pr-3 text-right tabular-nums text-[#20283b]">{s[f.key] != null ? Number(s[f.key]) : '—'}</td>
                      ))}
                      <td className="py-2 pr-3 text-right tabular-nums font-semibold text-[#20283b]">{money(Number(s.price || 0))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* POS Bill (thermal receipt) — view & print */}
      <Modal open={posOpen} onClose={() => setPosOpen(false)} title="POS Bill" maxWidth="max-w-sm">
        <style>{POS_RECEIPT_CSS}</style>
        <div className="bg-[#f5f7fb] rounded-xl p-3 border border-[#eef1f6]">
          <div className="shadow-sm">
            <PosReceipt ref={posReceiptRef} sale={sale as any} shop={shop as any} edits={edits} />
          </div>
        </div>
        <button
          onClick={() => posReceiptRef.current && printPosReceipt(posReceiptRef.current, `POS Bill ${sale.invoice_no}`)}
          className="w-full mt-4 flex items-center justify-center gap-2 py-2.5 bg-[#20283b] hover:bg-[#121827] text-white font-semibold rounded-lg text-sm transition-all duration-150 active:scale-[0.98]"
        >
          <Printer className="w-4 h-4" /> Print POS Bill
        </button>
      </Modal>

      <style jsx global>{`
        @media print {
          @page { margin: 10mm; size: A4; }
          body { background: white !important; }
          .print\\:hidden { display: none !important; }
        }
      `}</style>
    </div>
  );
}

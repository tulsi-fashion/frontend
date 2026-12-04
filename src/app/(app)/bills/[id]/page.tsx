'use client';
import { useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Printer, Link2, MessageCircle, Scissors, ReceiptText, Pencil } from 'lucide-react';
import PosReceipt, { POS_RECEIPT_CSS, printPosReceipt } from '../../../../components/PosReceipt';
import { api } from '../../../../lib/api';
import { money, formatDate, cn } from '../../../../lib/utils';
import { Sale, Shop, MEASUREMENT_FIELDS } from '../../../../types';
import InvoiceBody, { InvoiceSettlement as Settlement, InvoiceEdit } from '../../../../components/InvoiceBody';
import {
  PageHeader, PageBody, Button, ButtonLink, buttonClass, Card, CardHeader, DescItem, Badge, StatusBadge,
  Skeleton, Modal, TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../../components/ui';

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
      // no setLoading(true): on a tab revisit the bill already on screen stays while it refreshes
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
        <PageHeader back={{ href: '/bills', label: 'Bill history' }} title="Bill details" />
        <PageBody>
          <div className="tf-print-flow grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
            <Skeleton className="h-[520px] rounded-2xl" />
            <div className="space-y-5">
              <Skeleton className="h-56 rounded-2xl" />
              <Skeleton className="h-40 rounded-2xl" />
            </div>
          </div>
        </PageBody>
      </div>
    );
  }

  const due = Number(sale.amount_due) > 0;
  const paidPct = Number(sale.total) > 0 ? Math.min(100, (Number(sale.amount_paid) / Number(sale.total)) * 100) : 0;

  return (
    <div className="tf-fade-in">
      <div className="tf-no-print print:hidden">
        <PageHeader
          back={{ href: '/bills', label: 'Bill history' }}
          title={<span className="font-mono">{sale.invoice_no}</span>}
          meta={
            <>
              <StatusBadge status={sale.payment_status} />
              {Number(sale.edit_count) > 0 && <Badge tone="warning">Edited {sale.edit_count}×</Badge>}
            </>
          }
          subtitle={<>{sale.customer_name || 'Walk-in'} · {formatDate(sale.date)}</>}
          actions={
            <>
              <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
              <ButtonLink href={`/bills/${sale.id}/edit`} icon={Pencil}>Edit bill</ButtonLink>
            </>
          }
        />
      </div>

      <PageBody className="print:p-6 print:max-w-4xl print:mx-auto">
        <div className="tf-print-flow grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
          {/* Invoice + stitching */}
          <div className="space-y-5 min-w-0">
            <InvoiceBody sale={sale as any} shop={shop as any} settlements={settlements} edits={edits} showEditReason />

            {sale.stitchings && sale.stitchings.length > 0 && (
              <Card padding="none" className="tf-fade-in tf-no-print print:hidden">
                <CardHeader bordered icon={Scissors} title="Stitching measurements" description="All values in inches" />
                <TableWrap flush>
                  <THead>
                    <Th>Item</Th>
                    <Th>Label</Th>
                    {MEASUREMENT_FIELDS.map(f => <Th key={f.key} align="right">{f.label}</Th>)}
                    <Th align="right">Price</Th>
                  </THead>
                  <TBody>
                    {sale.stitchings.map(s => (
                      <Tr key={s.id} className="align-top">
                        <Td className="min-w-[180px]">
                          <span className="font-medium text-ink">{s.product_name}</span>
                          <span className="text-muted"> · {s.size} · Pc {s.piece_no}</span>
                          {s.notes && <p className="text-xs text-muted mt-0.5">{s.notes}</p>}
                        </Td>
                        <Td className="font-medium text-primary whitespace-nowrap">{s.label}</Td>
                        {MEASUREMENT_FIELDS.map(f => (
                          <Td key={f.key} align="right" className="tabular-nums text-ink">{s[f.key] != null ? Number(s[f.key]) : <span className="text-faint">—</span>}</Td>
                        ))}
                        <Td align="right" className="tabular-nums font-semibold text-ink whitespace-nowrap">{money(Number(s.price || 0))}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </TableWrap>
              </Card>
            )}
          </div>

          {/* Sidebar — hidden on print */}
          <aside className="tf-no-print space-y-5 lg:sticky lg:top-4 print:hidden">
            <Card padding="none">
              <div className="p-5">
                <p className="text-[13px] font-medium text-muted">Bill total</p>
                <p className="text-3xl font-bold text-ink tabular-nums tracking-tight mt-1">{money(sale.total)}</p>
                <div className="mt-4 h-2 rounded-full bg-subtle overflow-hidden">
                  <div
                    className={cn('h-full rounded-full transition-[width] duration-700 ease-out', due ? 'bg-warning' : 'bg-success')}
                    style={{ width: `${paidPct}%` }}
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-muted">Paid</p>
                    <p className="font-semibold text-success tabular-nums">{money(sale.amount_paid)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-muted">Due</p>
                    <p className={cn('font-semibold tabular-nums', due ? 'text-danger' : 'text-faint')}>{money(sale.amount_due)}</p>
                  </div>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-4 px-5 py-4 border-t border-line-soft">
                <DescItem label="Customer" value={sale.customer_name || '—'} className="col-span-2" />
                <DescItem label="Phone" value={sale.customer_phone ? <span className="tabular-nums">+91 {sale.customer_phone}</span> : '—'} />
                <DescItem label="Payment" value={sale.payment_method || '—'} />
                <DescItem label="Date" value={formatDate(sale.date)} />
                <DescItem label="Items" value={<span className="tabular-nums">{Array.isArray(sale.items) ? sale.items.length : '—'}</span>} />
              </dl>
            </Card>

            <Card padding="md">
              <CardHeader title="Share & print" />
              <div className="grid grid-cols-1 gap-2">
                <Button
                  icon={MessageCircle}
                  block
                  onClick={sendWhatsApp}
                  disabled={!sale.customer_phone}
                  className="bg-[#25d366] hover:bg-[#25d366]/90 shadow-none"
                >
                  Send on WhatsApp
                </Button>
                {sale.customer_id && (
                  <a
                    href={`/invoice/${encodeURIComponent(sale.invoice_no)}/${sale.customer_id}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={buttonClass({ variant: 'secondary', block: true })}
                  >
                    <Link2 className="w-4 h-4" /> Open public link
                  </a>
                )}
                <Button variant="secondary" icon={ReceiptText} block onClick={() => setPosOpen(true)}>POS bill</Button>
                <Button variant="secondary" icon={Printer} block onClick={() => window.print()}>Print A4 invoice</Button>
              </div>
            </Card>
          </aside>
        </div>
      </PageBody>

      {/* POS Bill (thermal receipt) — view & print */}
      <Modal
        open={posOpen}
        onClose={() => setPosOpen(false)}
        title="POS bill"
        size="sm"
        footer={
          <Button
            variant="dark"
            icon={Printer}
            block
            onClick={() => posReceiptRef.current && printPosReceipt(posReceiptRef.current, `POS Bill ${sale.invoice_no}`)}
          >
            Print POS bill
          </Button>
        }
      >
        <style>{POS_RECEIPT_CSS}</style>
        <div className="bg-subtle rounded-xl p-3 border border-line-soft">
          <div className="shadow-card">
            <PosReceipt ref={posReceiptRef} sale={sale as any} shop={shop as any} edits={edits} />
          </div>
        </div>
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

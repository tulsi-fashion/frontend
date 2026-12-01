'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Plus, Truck, RefreshCw } from 'lucide-react';
import { api } from '../../../lib/api';
import { money, formatDate } from '../../../lib/utils';
import { VendorRow } from '../../../types';
import { showToast } from '../../../components/ui/Toast';
import TopBar from '../../../components/layout/TopBar';
import PurchaseFormModal from '../../../components/vendors/PurchaseFormModal';

export default function VendorsPage() {
  const router = useRouter();
  const [vendors, setVendors] = useState<VendorRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [purchaseOpen, setPurchaseOpen] = useState(false);

  const load = useCallback(async (q: string) => {
    setLoading(true);
    try {
      const res = await api.get(`/api/vendors?search=${encodeURIComponent(q)}`);
      setVendors(res?.success?.data?.vendors || []);
    } catch {
      showToast('Failed to load vendors', 'error');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => load(search), search ? 300 : 0);
    return () => clearTimeout(t);
  }, [search, load]);

  const totals = vendors.reduce(
    (a, v) => ({ purchase: a.purchase + v.total_purchase, paid: a.paid + v.total_paid, due: a.due + v.due }),
    { purchase: 0, paid: 0, due: 0 }
  );

  const cards = [
    { label: 'Vendors', value: String(vendors.length), cls: 'bg-[#eef3ff] text-[#3479e6]' },
    { label: 'Total Purchased', value: money(totals.purchase), cls: 'bg-[#f9fafb] text-[#20283b]' },
    { label: 'Total Paid', value: money(totals.paid), cls: 'bg-[#eaf5ef] text-[#16804a]' },
    { label: 'Total Due', value: money(totals.due), cls: totals.due > 0 ? 'bg-[#fff0f1] text-[#b32642]' : 'bg-[#f9fafb] text-[#16804a]' },
  ];

  return (
    <div>
      <TopBar title="Vendors" />
      <div className="p-6 space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {cards.map(c => (
            <div key={c.label} className={`rounded-xl border border-[#e5e9f0] p-4 ${c.cls.split(' ')[0]} tf-fade-in`}>
              <p className="text-[11px] font-bold text-[#798397] uppercase tracking-wide">{c.label}</p>
              <p className={`text-xl font-black mt-1 tabular-nums ${c.cls.split(' ')[1]}`}>{loading ? '…' : c.value}</p>
            </div>
          ))}
        </div>

        <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-5">
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <div className="relative flex-1 min-w-48">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#798397]" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by vendor name or mobile…"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#e5e9f0] text-sm focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59]"
              />
            </div>
            <button onClick={() => load(search)} className="p-2.5 border border-[#e5e9f0] rounded-lg hover:bg-[#f5f7fb] text-[#798397] transition-colors" aria-label="Refresh">
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPurchaseOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#237a59] hover:bg-[#1d6649] text-white text-sm font-semibold rounded-lg transition-all duration-150 active:scale-95"
            >
              <Plus className="w-4 h-4" /> New Purchase
            </button>
          </div>

          {loading ? (
            <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-14 bg-[#f5f7fb] rounded-lg animate-pulse" />)}</div>
          ) : vendors.length === 0 ? (
            <div className="py-16 text-center text-[#798397] tf-fade-in">
              <Truck className="w-10 h-10 mx-auto mb-3 opacity-25" />
              <p className="text-sm">{search ? 'No vendors match your search' : 'No vendors yet. Record a purchase to add one automatically.'}</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-[#e5e9f0] tf-fade-in">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-[#f5f7fb] border-b border-[#e5e9f0]">
                    {['Vendor', 'Purchases', 'Total', 'Paid', 'Due', 'Last Purchase', ''].map((h, i) => (
                      <th key={i} className={`px-4 py-3 text-[11px] font-bold text-[#798397] uppercase tracking-wide whitespace-nowrap ${i >= 1 && i <= 4 ? 'text-right' : 'text-left'}`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f0f2f5]">
                  {vendors.map(v => (
                    <tr key={v.id} onClick={() => router.push(`/vendors/${v.id}`)} className="hover:bg-[#f9fafb] cursor-pointer transition-colors">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#20283b]">{v.name}</p>
                        <p className="text-xs text-[#798397] font-mono">{v.phone}</p>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{v.purchase_count}</td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">{money(v.total_purchase)}</td>
                      <td className="px-4 py-3 text-right text-[#16804a] font-semibold tabular-nums">{money(v.total_paid)}</td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {v.due > 0 ? <span className="font-bold text-[#b32642]">{money(v.due)}</span> : <span className="text-[#16804a] font-semibold">Clear</span>}
                      </td>
                      <td className="px-4 py-3 text-[#798397] whitespace-nowrap">{v.last_purchase_date ? formatDate(v.last_purchase_date) : '—'}</td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/vendors/${v.id}`}
                          onClick={e => e.stopPropagation()}
                          className="inline-block px-3 py-1.5 bg-[#20273d] hover:bg-[#2d3650] text-white text-xs font-semibold rounded-lg transition-colors"
                        >
                          View
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <PurchaseFormModal open={purchaseOpen} onClose={() => setPurchaseOpen(false)} onSaved={() => load(search)} />
    </div>
  );
}

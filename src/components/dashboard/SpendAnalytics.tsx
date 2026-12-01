'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Truck, Wallet, ArrowRight } from 'lucide-react';
import { api } from '../../lib/api';
import { money, today } from '../../lib/utils';

interface VendorSummary { vendor_count: number; total_due: number; period_purchase: number; period_paid: number }
interface ExpenseSummary { total: number; by_category: { category: string; total: number }[] }

/** Dashboard-only analytics for the Vendors & Expenses modules: totals for this month, no line items. */
export default function SpendAnalytics() {
  const [vendor, setVendor] = useState<VendorSummary | null>(null);
  const [expense, setExpense] = useState<ExpenseSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const ym = today().slice(0, 7);
    const [y, m] = ym.split('-').map(Number);
    const qs = `from=${ym}-01&to=${ym}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
    Promise.all([api.get(`/api/vendors/summary?${qs}`), api.get(`/api/expenses/summary?${qs}`)])
      .then(([v, e]) => {
        setVendor(v?.success?.data || null);
        setExpense(e?.success?.data || null);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const maxCat = Math.max(1, ...(expense?.by_category || []).map(c => c.total));
  const monthName = new Date().toLocaleDateString('en-IN', { month: 'long' });

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#20283b] flex items-center gap-2"><Truck className="w-4 h-4 text-[#798397]" /> Vendor Purchases</h2>
          <Link href="/vendors" className="text-xs font-semibold text-[#3479e6] hover:underline inline-flex items-center gap-1">Vendors <ArrowRight className="w-3 h-3" /></Link>
        </div>
        {loading ? <div className="h-24 bg-[#f5f7fb] rounded-lg animate-pulse" /> : (
          <div className="grid grid-cols-3 gap-3 tf-fade-in">
            <Tile label={`Bought in ${monthName}`} value={money(vendor?.period_purchase || 0)} />
            <Tile label={`Paid in ${monthName}`} value={money(vendor?.period_paid || 0)} tone="green" />
            <Tile label="Total Vendor Due" value={money(vendor?.total_due || 0)} tone={(vendor?.total_due || 0) > 0 ? 'red' : 'green'} />
          </div>
        )}
      </div>

      <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-bold text-[#20283b] flex items-center gap-2"><Wallet className="w-4 h-4 text-[#798397]" /> Expenses · {monthName}</h2>
          <Link href="/expenses" className="text-xs font-semibold text-[#3479e6] hover:underline inline-flex items-center gap-1">Expenses <ArrowRight className="w-3 h-3" /></Link>
        </div>
        {loading ? <div className="h-24 bg-[#f5f7fb] rounded-lg animate-pulse" /> : (
          <div className="tf-fade-in">
            <p className="text-2xl font-black text-[#20283b] tabular-nums">{money(expense?.total || 0)}</p>
            <div className="mt-3 space-y-2">
              {(expense?.by_category || []).length === 0 && <p className="text-sm text-[#798397]">No expenses this month</p>}
              {(expense?.by_category || []).slice(0, 4).map(c => (
                <div key={c.category}>
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-[#20283b]">{c.category}</span>
                    <span className="font-bold tabular-nums">{money(c.total)}</span>
                  </div>
                  <div className="h-1.5 mt-1 rounded-full bg-[#f0f2f5] overflow-hidden">
                    <div className="h-full rounded-full bg-[#3479e6] transition-all duration-500 ease-out" style={{ width: `${(c.total / maxCat) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'green' | 'red' }) {
  const fg = tone === 'green' ? 'text-[#16804a]' : tone === 'red' ? 'text-[#b32642]' : 'text-[#20283b]';
  return (
    <div className="rounded-xl bg-[#f9fafb] border border-[#eef1f6] p-3">
      <p className="text-[10px] font-bold text-[#798397] uppercase tracking-wide">{label}</p>
      <p className={`text-base font-black mt-1 tabular-nums ${fg}`}>{value}</p>
    </div>
  );
}

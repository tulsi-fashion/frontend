'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, Receipt, Wallet, ChevronLeft, ChevronRight } from 'lucide-react';
import { api } from '../../../lib/api';
import { money, formatDate, today } from '../../../lib/utils';
import { EXPENSE_CATEGORIES, Expense, PAY_METHODS } from '../../../types';
import { showToast } from '../../../components/ui/Toast';
import TopBar from '../../../components/layout/TopBar';
import Modal from '../../../components/ui/Modal';
import Select from '../../../components/ui/Select';
import DatePicker from '../../../components/ui/DatePicker';
import ImageUpload from '../../../components/ui/ImageUpload';

const input = 'w-full px-3 py-2.5 rounded-lg border border-[#e5e9f0] text-sm focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59]';
const labelCls = 'block text-xs font-bold text-[#798397] uppercase tracking-wide mb-1.5';
const EMPTY = { category: '', title: '', amount: '', payment_method: 'Cash', date: '', notes: '', receipt_url: '' };

function monthRange(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  return { from: `${ym}-01`, to: `${ym}-${String(last).padStart(2, '0')}` };
}
function shiftMonth(ym: string, by: number) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function monthLabel(ym: string) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}

interface Summary { total: number; count: number; by_category: { category: string; total: number; count: number }[] }

export default function ExpensesPage() {
  const [month, setMonth] = useState(today().slice(0, 7));
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [summary, setSummary] = useState<Summary>({ total: 0, count: 0, by_category: [] });
  const [usedCats, setUsedCats] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [confirmDel, setConfirmDel] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { from, to } = monthRange(month);
      const qs = new URLSearchParams({ from, to, ...(category && { category }), ...(search.trim() && { search: search.trim() }) });
      const res = await api.get(`/api/expenses?${qs}`);
      const d = res?.success?.data;
      setExpenses(d?.expenses || []);
      setSummary(d?.summary || { total: 0, count: 0, by_category: [] });
      setUsedCats(d?.used_categories || []);
    } catch {
      showToast('Failed to load expenses', 'error');
    } finally {
      setLoading(false);
    }
  }, [month, category, search]);

  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const allCats = useMemo(() => Array.from(new Set([...EXPENSE_CATEGORIES, ...usedCats])), [usedCats]);
  const maxCat = Math.max(1, ...summary.by_category.map(c => c.total));

  function openNew(cat = '') {
    setEditingId(null);
    setForm({ ...EMPTY, category: cat, date: today() });
    setFormOpen(true);
  }
  function openEdit(e: Expense) {
    setEditingId(e.id);
    setForm({
      category: e.category, title: e.title || '', amount: String(e.amount), payment_method: e.payment_method,
      date: e.date, notes: e.notes || '', receipt_url: e.receipt_url || '',
    });
    setFormOpen(true);
  }

  async function save() {
    if (!form.category.trim()) { showToast('Choose a category', 'error'); return; }
    const amount = Number(form.amount) || 0;
    if (amount <= 0) { showToast('Enter an amount', 'error'); return; }
    setSaving(true);
    try {
      const body = {
        category: form.category.trim(), title: form.title.trim() || undefined, amount,
        payment_method: form.payment_method, date: form.date || today(),
        notes: form.notes.trim() || undefined, receipt_url: form.receipt_url || undefined,
      };
      const res = editingId ? await api.put(`/api/expenses/${editingId}`, body) : await api.post('/api/expenses', body);
      if (!res?.success) { showToast(res?.error?.message || 'Failed to save expense', 'error'); return; }
      showToast(editingId ? 'Expense updated' : `${form.category} expense of ${money(amount)} added`);
      setFormOpen(false);
      load();
    } catch {
      showToast('Failed to save expense', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function doDelete() {
    if (!confirmDel) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/api/expenses/${confirmDel.id}`);
      if (!res?.success) { showToast(res?.error?.message || 'Delete failed', 'error'); return; }
      showToast('Expense deleted');
      setConfirmDel(null);
      load();
    } catch {
      showToast('Delete failed', 'error');
    } finally {
      setDeleting(false);
    }
  }

  const isCurrentMonth = month === today().slice(0, 7);

  return (
    <div>
      <TopBar title="Expenses" />
      <div className="p-6 space-y-5">
        {/* Month switcher + add */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="inline-flex items-center gap-1 bg-white border border-[#e5e9f0] rounded-lg p-1 shadow-sm">
            <button onClick={() => setMonth(m => shiftMonth(m, -1))} className="p-1.5 rounded-md hover:bg-[#f5f7fb] text-[#798397] transition-colors" aria-label="Previous month"><ChevronLeft className="w-4 h-4" /></button>
            <span className="px-3 text-sm font-bold text-[#20283b] min-w-36 text-center">{monthLabel(month)}</span>
            <button onClick={() => setMonth(m => shiftMonth(m, 1))} disabled={isCurrentMonth} className="p-1.5 rounded-md hover:bg-[#f5f7fb] text-[#798397] transition-colors disabled:opacity-30" aria-label="Next month"><ChevronRight className="w-4 h-4" /></button>
          </div>
          <button onClick={() => openNew()} className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#237a59] hover:bg-[#1d6649] text-white text-sm font-semibold rounded-lg transition-all duration-150 active:scale-95">
            <Plus className="w-4 h-4" /> Add Expense
          </button>
        </div>

        <div className="grid lg:grid-cols-[320px_1fr] gap-5">
          {/* Summary */}
          <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-5 h-fit">
            <p className="text-[11px] font-bold text-[#798397] uppercase tracking-wide">Total Spent</p>
            <p className="text-3xl font-black text-[#20283b] tabular-nums mt-1">{loading ? '…' : money(summary.total)}</p>
            <p className="text-xs text-[#798397] mt-0.5">{summary.count} entr{summary.count === 1 ? 'y' : 'ies'} · {monthLabel(month)}</p>

            <div className="mt-5 space-y-3">
              {summary.by_category.length === 0 && !loading && <p className="text-sm text-[#798397]">No expenses this month</p>}
              {summary.by_category.map(c => (
                <button key={c.category} onClick={() => setCategory(cur => cur === c.category ? '' : c.category)} className="block w-full text-left group">
                  <div className="flex justify-between text-sm">
                    <span className={`font-semibold transition-colors ${category === c.category ? 'text-[#237a59]' : 'text-[#20283b] group-hover:text-[#237a59]'}`}>{c.category}</span>
                    <span className="font-bold tabular-nums text-[#20283b]">{money(c.total)}</span>
                  </div>
                  <div className="h-2 mt-1 rounded-full bg-[#f0f2f5] overflow-hidden">
                    <div className={`h-full rounded-full transition-all duration-500 ease-out ${category === c.category ? 'bg-[#237a59]' : 'bg-[#3479e6]'}`} style={{ width: `${(c.total / maxCat) * 100}%` }} />
                  </div>
                </button>
              ))}
            </div>

            <p className="text-[11px] font-bold text-[#798397] uppercase tracking-wide mt-6 mb-2">Quick add</p>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATEGORIES.slice(0, 6).map(c => (
                <button key={c} onClick={() => openNew(c)} className="px-2.5 py-1 rounded-full border border-[#e5e9f0] text-xs font-semibold text-[#20283b] hover:border-[#237a59] hover:text-[#237a59] transition-colors active:scale-95">
                  + {c}
                </button>
              ))}
            </div>
          </div>

          {/* List */}
          <div className="bg-white rounded-xl border border-[#e5e9f0] shadow-sm p-5">
            <div className="flex gap-3 mb-4 flex-wrap">
              <div className="relative flex-1 min-w-48">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#798397]" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search title or notes…"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#e5e9f0] text-sm focus:outline-none focus:ring-2 focus:ring-[#237a59]/25 focus:border-[#237a59]" />
              </div>
              <Select
                value={category}
                onChange={setCategory}
                options={[{ value: '', label: 'All categories' }, ...allCats.map(c => ({ value: c, label: c }))]}
                className="w-48"
              />
            </div>

            {loading ? (
              <div className="space-y-2">{[...Array(5)].map((_, i) => <div key={i} className="h-12 bg-[#f5f7fb] rounded-lg animate-pulse" />)}</div>
            ) : expenses.length === 0 ? (
              <div className="py-16 text-center text-[#798397] tf-fade-in">
                <Wallet className="w-10 h-10 mx-auto mb-3 opacity-25" />
                <p className="text-sm">No expenses found</p>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[#e5e9f0] tf-fade-in">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-[#f5f7fb] border-b border-[#e5e9f0]">
                      {['Date', 'Category', 'Details', 'Method', 'Amount', ''].map((h, i) => (
                        <th key={i} className={`px-4 py-3 text-[11px] font-bold text-[#798397] uppercase tracking-wide whitespace-nowrap ${i === 4 ? 'text-right' : 'text-left'}`}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f0f2f5]">
                    {expenses.map(e => (
                      <tr key={e.id} className="hover:bg-[#f9fafb] transition-colors">
                        <td className="px-4 py-3 whitespace-nowrap">{formatDate(e.date)}</td>
                        <td className="px-4 py-3"><span className="px-2 py-0.5 rounded-full bg-[#eef3ff] text-[#3479e6] text-xs font-semibold whitespace-nowrap">{e.category}</span></td>
                        <td className="px-4 py-3">
                          <p className="text-[#20283b]">{e.title || '—'}</p>
                          {e.notes && <p className="text-xs text-[#798397]">{e.notes}</p>}
                        </td>
                        <td className="px-4 py-3 text-[#798397]">{e.payment_method}</td>
                        <td className="px-4 py-3 text-right font-bold tabular-nums">{money(e.amount)}</td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            {e.receipt_url && (
                              <button onClick={() => setReceipt(e.receipt_url!)} className="p-1.5 rounded-lg text-[#798397] hover:bg-[#f5f7fb] hover:text-[#20283b] transition-colors" aria-label="View receipt"><Receipt className="w-3.5 h-3.5" /></button>
                            )}
                            <button onClick={() => openEdit(e)} className="p-1.5 rounded-lg text-[#798397] hover:bg-[#f5f7fb] hover:text-[#20283b] transition-colors" aria-label="Edit"><Pencil className="w-3.5 h-3.5" /></button>
                            <button onClick={() => setConfirmDel(e)} className="p-1.5 rounded-lg text-[#b32642] hover:bg-[#fff0f1] transition-colors" aria-label="Delete"><Trash2 className="w-3.5 h-3.5" /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add / edit */}
      <Modal open={formOpen} onClose={() => setFormOpen(false)} title={editingId ? 'Edit Expense' : 'Add Expense'} maxWidth="max-w-lg">
        <div className="space-y-4">
          <div>
            <label className={labelCls}>Category *</label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {allCats.map(c => (
                <button key={c} type="button" onClick={() => setForm(f => ({ ...f, category: c }))}
                  className={`px-2.5 py-1 rounded-full border text-xs font-semibold transition-all duration-150 active:scale-95 ${form.category === c ? 'bg-[#237a59] border-[#237a59] text-white' : 'border-[#e5e9f0] text-[#20283b] hover:border-[#237a59]'}`}>
                  {c}
                </button>
              ))}
            </div>
            <input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value.slice(0, 60) }))} placeholder="Or type a new category" className={input} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Amount (₹) *</label>
              <input type="number" min="0" step="0.01" value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} className={`${input} text-right font-bold tabular-nums`} />
            </div>
            <div>
              <label className={labelCls}>Date</label>
              <DatePicker value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} clearable={false} max={today()} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelCls}>Title</label>
              <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value.slice(0, 150) }))} placeholder="e.g. Nov electricity bill" className={input} />
            </div>
            <div>
              <label className={labelCls}>Method</label>
              <Select value={form.payment_method} onChange={v => setForm(f => ({ ...f, payment_method: v }))} options={PAY_METHODS.map(m => ({ value: m, label: m }))} searchable={false} />
            </div>
          </div>
          <div>
            <label className={labelCls}>Notes</label>
            <input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value.slice(0, 1000) }))} placeholder="Optional" className={input} />
          </div>
          <ImageUpload
            label="Bill / Receipt Photo"
            folder="expenses"
            existingUrls={form.receipt_url ? [form.receipt_url] : []}
            onChange={url => setForm(f => ({ ...f, receipt_url: url }))}
            onRemoveExisting={() => setForm(f => ({ ...f, receipt_url: '' }))}
          />
          <button onClick={save} disabled={saving}
            className="w-full py-3 bg-[#237a59] hover:bg-[#1d6649] text-white font-bold rounded-xl text-sm transition-all duration-150 active:scale-[0.98] disabled:opacity-50">
            {saving ? 'Saving…' : editingId ? 'Save Changes' : 'Add Expense'}
          </button>
        </div>
      </Modal>

      <Modal open={!!confirmDel} onClose={() => setConfirmDel(null)} title="Delete Expense?" maxWidth="max-w-sm">
        {confirmDel && (
          <div className="space-y-4">
            <p className="text-sm text-[#20283b]">
              <span className="font-semibold">{confirmDel.category}{confirmDel.title ? ` — ${confirmDel.title}` : ''}</span> ({money(confirmDel.amount)}, {formatDate(confirmDel.date)}) will be removed permanently.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button onClick={() => setConfirmDel(null)} className="py-2.5 border border-[#e5e9f0] hover:bg-[#f5f7fb] rounded-lg text-sm font-semibold transition-colors">Cancel</button>
              <button onClick={doDelete} disabled={deleting} className="py-2.5 bg-[#b32642] hover:bg-[#962036] text-white rounded-lg text-sm font-semibold transition-colors disabled:opacity-50">
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!receipt} onClose={() => setReceipt(null)} title="Receipt" maxWidth="max-w-2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {receipt && <img src={receipt} alt="Receipt" className="w-full max-h-[70vh] object-contain rounded-lg" />}
      </Modal>
    </div>
  );
}

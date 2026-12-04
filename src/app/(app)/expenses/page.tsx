'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Receipt, Wallet, ChevronLeft, ChevronRight, X, PieChart } from 'lucide-react';
import { api } from '../../../lib/api';
import { money, formatDate, today, cn } from '../../../lib/utils';
import { EXPENSE_CATEGORIES, Expense, PAY_METHODS } from '../../../types';
import {
  PageHeader, PageBody, Card, CardHeader, Button, IconButton, Input, SearchInput, Field, FormGrid, Badge, Chip,
  EmptyState, Skeleton, SkeletonRows, RefreshBar, Modal, ConfirmDialog, Select, DatePicker, TableWrap, THead, Th, TBody, Tr, Td, showToast,
} from '../../../components/ui';
import ImageUpload from '../../../components/ui/ImageUpload';
import { useLoadPhase } from '../../../lib/hooks';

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
  const { initialLoading, refreshing } = useLoadPhase(loading);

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

  // slide direction for the month label animation (presentation only)
  const [slide, setSlide] = useState<'next' | 'prev'>('next');
  const goMonth = (by: number) => { setSlide(by > 0 ? 'next' : 'prev'); setMonth(m => shiftMonth(m, by)); };

  // keep dialog content while the close animation plays
  const [lastDel, setLastDel] = useState<Expense | null>(null);
  if (confirmDel && confirmDel !== lastDel) setLastDel(confirmDel);
  const delShown = confirmDel || lastDel;
  const [lastReceipt, setLastReceipt] = useState<string | null>(null);
  if (receipt && receipt !== lastReceipt) setLastReceipt(receipt);
  const receiptShown = receipt || lastReceipt;

  const sortedCats = [...summary.by_category].sort((a, b) => b.total - a.total);

  return (
    <div>
      <PageHeader
        title="Expenses"
        subtitle="Track what the shop spends each month"
        actions={
          <>
            <div className="inline-flex items-center gap-0.5 h-10 bg-surface border border-line rounded-lg px-1 shadow-card">
              <IconButton icon={ChevronLeft} label="Previous month" size="sm" onClick={() => goMonth(-1)} />
              <span className="w-36 overflow-hidden text-center">
                <span key={month} className={cn('block text-sm font-semibold text-ink', slide === 'next' ? 'tf-slide-next' : 'tf-slide-prev')}>
                  {monthLabel(month)}
                </span>
              </span>
              <IconButton icon={ChevronRight} label="Next month" size="sm" onClick={() => goMonth(1)} disabled={isCurrentMonth} />
            </div>
            <Button icon={Plus} onClick={() => openNew()}>Add expense</Button>
          </>
        }
      />

      <PageBody>
        {/* Month overview */}
        <Card padding="none" className="overflow-hidden relative">
          <RefreshBar active={refreshing} />
          <div className={cn('grid lg:grid-cols-[300px_minmax(0,1fr)] transition-opacity duration-200', refreshing && 'opacity-70')}>
            {/* Total + quick add */}
            <div className="p-5 sm:p-6 bg-soft border-b lg:border-b-0 lg:border-r border-line-soft flex flex-col">
              <p className="text-[13px] font-medium text-muted">Total spent</p>
              {initialLoading ? (
                <Skeleton className="h-9 w-40 mt-1.5" />
              ) : (
                <p key={month + summary.total} className="text-3xl font-bold text-ink tabular-nums tracking-tight mt-1 tf-fade-in">{money(summary.total)}</p>
              )}
              <p className="text-[13px] text-muted mt-1">
                {summary.count} entr{summary.count === 1 ? 'y' : 'ies'} · {monthLabel(month)}
              </p>

              <div className="mt-6 lg:mt-auto lg:pt-6">
                <p className="text-[13px] font-medium text-ink-2 mb-2">Quick add</p>
                <div className="flex flex-wrap gap-1.5">
                  {EXPENSE_CATEGORIES.slice(0, 6).map(c => (
                    <Chip key={c} onClick={() => openNew(c)}>
                      <Plus className="w-3 h-3" /> {c}
                    </Chip>
                  ))}
                </div>
              </div>
            </div>

            {/* Category breakdown */}
            <div className="p-5 sm:p-6 min-w-0">
              <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                <div>
                  <h2 className="text-[15px] font-semibold text-ink">By category</h2>
                  <p className="text-[13px] text-muted mt-0.5">Click a category to filter the list</p>
                </div>
                {category && (
                  <Button size="xs" variant="ghost" icon={X} onClick={() => setCategory('')} className="tf-fade-in">Clear filter</Button>
                )}
              </div>
              {initialLoading ? (
                <SkeletonRows rows={4} rowClassName="h-8" />
              ) : sortedCats.length === 0 ? (
                <EmptyState icon={PieChart} title="No expenses this month" compact className="py-6" />
              ) : (
                <div className="grid sm:grid-cols-2 gap-x-8 gap-y-1">
                  {sortedCats.map(c => {
                    const active = category === c.category;
                    const dim = !!category && !active;
                    const share = summary.total > 0 ? Math.round((c.total / summary.total) * 100) : 0;
                    return (
                      <button
                        key={c.category}
                        onClick={() => setCategory(cur => cur === c.category ? '' : c.category)}
                        aria-pressed={active}
                        className={cn(
                          'block w-full text-left rounded-lg px-2.5 py-2 -mx-2.5 transition-colors',
                          active ? 'bg-primary-soft' : 'hover:bg-soft',
                        )}
                      >
                        <div className="flex items-baseline justify-between gap-3 text-sm">
                          <span className={cn('font-medium truncate transition-colors', active ? 'text-primary' : dim ? 'text-muted' : 'text-ink')}>
                            {c.category}
                            <span className="ml-1.5 text-xs font-normal text-faint tabular-nums">{c.count}</span>
                          </span>
                          <span className="shrink-0 tabular-nums">
                            <span className={cn('font-semibold', dim ? 'text-muted' : 'text-ink')}>{money(c.total)}</span>
                            <span className="ml-1.5 text-xs text-faint">{share}%</span>
                          </span>
                        </div>
                        <div className="h-1.5 mt-1.5 rounded-full bg-subtle overflow-hidden">
                          <div
                            className={cn('h-full rounded-full transition-all duration-500 ease-out', active ? 'bg-primary' : dim ? 'bg-primary/20' : 'bg-primary/45')}
                            style={{ width: `${(c.total / maxCat) * 100}%` }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* List */}
        <Card padding="none" className="relative">
          <RefreshBar active={refreshing} />
          <CardHeader
            bordered
            title="All expenses"
            description={initialLoading ? 'Loading…' : `${expenses.length} shown${category ? ` in ${category}` : ''}`}
            actions={
              <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                <SearchInput value={search} onChange={setSearch} placeholder="Search title or notes…" inputSize="sm" wrapperClassName="flex-1 sm:w-60" />
                <Select
                  compact
                  value={category}
                  onChange={setCategory}
                  options={[{ value: '', label: 'All categories' }, ...allCats.map(c => ({ value: c, label: c }))]}
                  className="w-full sm:w-48"
                />
              </div>
            }
          />

          <div className={cn('transition-opacity duration-200', refreshing && 'opacity-60')}>
          {initialLoading ? (
            <SkeletonRows rows={5} className="p-4 sm:p-5" />
          ) : expenses.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No expenses found"
              description={search || category ? 'Try clearing the search or category filter.' : `Nothing recorded for ${monthLabel(month)} yet.`}
              action={<Button icon={Plus} onClick={() => openNew(category)}>Add expense</Button>}
            />
          ) : (
            <div className="tf-fade-in">
              <TableWrap flush>
                <THead>
                  <Th>Date</Th>
                  <Th>Category</Th>
                  <Th>Details</Th>
                  <Th>Method</Th>
                  <Th align="right">Amount</Th>
                  <Th align="right"><span className="sr-only">Actions</span></Th>
                </THead>
                <TBody>
                  {expenses.map(e => (
                    <Tr key={e.id} className="group tf-list-in">
                      <Td className="whitespace-nowrap text-muted">{formatDate(e.date)}</Td>
                      <Td><Badge tone="primary">{e.category}</Badge></Td>
                      <Td className="min-w-48">
                        <p className="text-ink">{e.title || '—'}</p>
                        {e.notes && <p className="text-xs text-muted mt-0.5">{e.notes}</p>}
                      </Td>
                      <Td className="text-muted whitespace-nowrap">{e.payment_method}</Td>
                      <Td align="right" className="font-semibold text-ink tabular-nums whitespace-nowrap">{money(e.amount)}</Td>
                      <Td align="right">
                        <div className="flex justify-end gap-0.5">
                          {e.receipt_url && <IconButton icon={Receipt} label="View receipt" size="sm" onClick={() => setReceipt(e.receipt_url!)} />}
                          <IconButton icon={Pencil} label="Edit" size="sm" onClick={() => openEdit(e)} />
                          <IconButton icon={Trash2} label="Delete" size="sm" variant="danger" onClick={() => setConfirmDel(e)} />
                        </div>
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </TableWrap>
            </div>
          )}
          </div>
        </Card>
      </PageBody>

      {/* Add / edit */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingId ? 'Edit expense' : 'Add expense'}
        icon={Wallet}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)} disabled={saving}>Cancel</Button>
            <Button onClick={save} loading={saving}>{saving ? 'Saving…' : editingId ? 'Save changes' : 'Add expense'}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Category" required hint="Pick one or type a new category">
            <div className="flex flex-wrap gap-1.5 mb-2.5">
              {allCats.map(c => (
                <Chip key={c} active={form.category === c} onClick={() => setForm(f => ({ ...f, category: c }))}>{c}</Chip>
              ))}
            </div>
            <Input value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value.slice(0, 60) }))} placeholder="Or type a new category" />
          </Field>
          <FormGrid cols={2}>
            <Field label="Amount" required>
              <Input
                type="number" min="0" step="0.01" inputMode="decimal" prefix="₹"
                value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                className="text-right font-semibold tabular-nums"
              />
            </Field>
            <Field label="Date">
              <DatePicker value={form.date} onChange={v => setForm(f => ({ ...f, date: v }))} clearable={false} max={today()} />
            </Field>
            <Field label="Title">
              <Input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value.slice(0, 150) }))} placeholder="e.g. Nov electricity bill" />
            </Field>
            <Field label="Method">
              <Select value={form.payment_method} onChange={v => setForm(f => ({ ...f, payment_method: v }))} options={PAY_METHODS.map(m => ({ value: m, label: m }))} searchable={false} />
            </Field>
          </FormGrid>
          <Field label="Notes">
            <Input value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value.slice(0, 1000) }))} placeholder="Optional" />
          </Field>
          <ImageUpload
            label="Bill / Receipt Photo"
            folder="expenses"
            existingUrls={form.receipt_url ? [form.receipt_url] : []}
            onChange={url => setForm(f => ({ ...f, receipt_url: url }))}
            onRemoveExisting={() => setForm(f => ({ ...f, receipt_url: '' }))}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={!!confirmDel}
        onClose={() => setConfirmDel(null)}
        onConfirm={doDelete}
        loading={deleting}
        title="Delete expense?"
        confirmLabel="Delete"
        message={delShown && (
          <>
            <span className="font-semibold text-ink">{delShown.category}{delShown.title ? ` — ${delShown.title}` : ''}</span>{' '}
            (<span className="tabular-nums">{money(delShown.amount)}</span>, {formatDate(delShown.date)}) will be removed permanently.
          </>
        )}
      />

      <Modal open={!!receipt} onClose={() => setReceipt(null)} title="Receipt" icon={Receipt} size="2xl">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {receiptShown && <img src={receiptShown} alt="Receipt" className="w-full max-h-[70vh] object-contain rounded-lg bg-subtle" />}
      </Modal>
    </div>
  );
}

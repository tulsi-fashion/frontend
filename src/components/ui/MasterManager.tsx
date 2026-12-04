'use client';
import { useEffect, useState, useCallback, useRef } from 'react';
import {
  Plus, Pencil, Trash2, Layers, CheckCircle2, PauseCircle, Inbox, Undo2, Archive, X, Loader2, SlidersHorizontal, ChevronLeft, ChevronRight,
} from 'lucide-react';
import { api } from '../../lib/api';
import { cn } from '../../lib/utils';
import { useOnChange } from '../../lib/hooks';
import { showToast } from './Toast';
import Modal from './Modal';
import Select from './Select';
import DatePicker from './DatePicker';
import Button, { IconButton } from './Button';
import Input, { SearchInput } from './Input';
import Field from './Field';
import Card from './Card';
import { StatusBadge } from './Badge';
import StatCard from './StatCard';
import Segmented from './Segmented';
import ConfirmDialog from './ConfirmDialog';
import { EmptyState, Spinner } from './Feedback';
import { TableWrap, THead, Th, TBody, Td, TEmpty } from './Table';
import PageHeader, { PageBody } from '../layout/TopBar';

export interface MasterRow {
  id: string;
  name: string;
  slug?: string;
  sort_order?: number;
  is_active: boolean;
  is_deleted?: boolean;
  created_at?: string;
}

interface Props {
  title: string; // "Categories"
  singular: string; // "Category"
  basePath: string; // "/api/categories"
  hasSortOrder?: boolean;
}

type Filter = 'all' | 'active' | 'inactive' | 'deleted';
type Sort = 'default' | 'name_asc' | 'name_desc' | 'newest' | 'oldest';
type Counts = { all: number; active: number; inactive: number; deleted: number };

type RowState = 'active' | 'inactive' | 'deleted';
const stateOf = (r: Pick<MasterRow, 'is_active' | 'is_deleted'>): RowState =>
  r.is_deleted ? 'deleted' : r.is_active ? 'active' : 'inactive';

// move one row between state buckets without refetching
function bump(c: Counts, from: RowState | null, to: RowState | null): Counts {
  const n = { ...c };
  const adj = (s: RowState | null, d: number) => {
    if (!s) return;
    n[s] += d;
    if (s !== 'deleted') n.all += d;
  };
  adj(from, -1);
  adj(to, 1);
  return n;
}

const matchesFilter = (r: MasterRow, f: Filter) => (f === 'all' ? !r.is_deleted : stateOf(r) === f);

function sortRows(list: MasterRow[], sort: Sort, hasSortOrder?: boolean): MasterRow[] {
  const byName = (a: MasterRow, b: MasterRow) => a.name.localeCompare(b.name);
  const time = (r: MasterRow) => (r.created_at ? new Date(r.created_at).getTime() : 0);
  const out = [...list];
  if (sort === 'name_asc') return out.sort(byName);
  if (sort === 'name_desc') return out.sort((a, b) => byName(b, a));
  if (sort === 'newest') return out.sort((a, b) => time(b) - time(a));
  if (sort === 'oldest') return out.sort((a, b) => time(a) - time(b));
  return out.sort((a, b) => (hasSortOrder ? (a.sort_order ?? 0) - (b.sort_order ?? 0) || byName(a, b) : byName(a, b)));
}

// number that eases to its new value
function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const k = Math.min((now - t0) / 450, 1);
      const eased = 1 - Math.pow(1 - k, 3);
      setShown(Math.round(start + (value - start) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value]);
  return <>{shown}</>;
}

/** Row on/off switch with an inline busy spinner (kit Switch has no busy state). */
function RowSwitch({ on, busy, onClick, title }: { on: boolean; busy?: boolean; onClick: () => void; title: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-busy={busy}
      disabled={busy}
      title={title}
      onClick={onClick}
      className={cn(
        'relative w-10 h-[22px] rounded-full shrink-0 transition-colors duration-300 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
        on ? 'bg-primary' : 'bg-line-strong',
        busy ? 'cursor-wait' : 'active:scale-95',
      )}
    >
      <span
        className={cn(
          'absolute top-[3px] left-[3px] w-4 h-4 rounded-full bg-white shadow-sm flex items-center justify-center transition-transform duration-300 ease-[cubic-bezier(.34,1.56,.64,1)]',
          on && 'translate-x-[18px]',
        )}
      >
        {busy && <Loader2 className={cn('w-3 h-3 animate-spin', on ? 'text-primary' : 'text-faint')} />}
      </span>
    </button>
  );
}

const SORT_OPTIONS = [
  { value: 'default', label: 'Default order' },
  { value: 'name_asc', label: 'Name A to Z' },
  { value: 'name_desc', label: 'Name Z to A' },
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
];

export default function MasterManager(p: Props) {
  const [rows, setRows] = useState<MasterRow[]>([]);
  const [loading, setLoading] = useState(true); // first load / any fetch
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('default');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [counts, setCounts] = useState<Counts>({ all: 0, active: 0, inactive: 0, deleted: 0 });
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [limit, setLimit] = useState(10);
  const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];
  const [busyId, setBusyId] = useState<string | null>(null); // row-level action loader
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<MasterRow | null>(null);
  const [form, setForm] = useState({ name: '', sort_order: '' });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [optimistic, setOptimistic] = useState<Record<string, boolean>>({}); // switch position while the API call runs
  const [leaving, setLeaving] = useState<Set<string>>(new Set()); // rows animating out
  const [flash] = useState<Record<string, 'create' | 'update'>>({}); // rows animating in / updated
  const [fresh, setFresh] = useState(false); // stagger rows right after a fetch
  const [confirmRow, setConfirmRow] = useState<MasterRow | null>(null); // row awaiting delete confirmation
  const reqId = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(limit), page: String(page), status: filter });
      if (search.trim()) params.set('search', search.trim());
      if (sort !== 'default') params.set('sort', sort);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      const res = await api.get(`${p.basePath}?${params}`);
      if (id !== reqId.current) return; // a newer request superseded this one
      if (res?.error) {
        showToast(res.error.message || `Failed to load ${p.title.toLowerCase()}`, 'error');
        setRows([]);
        return;
      }
      const d = res?.success?.data;
      setRows(Array.isArray(d?.items) ? d.items : []);
      if (d?.counts) setCounts(d.counts);
      if (d?.total != null) setTotal(d.total);
      if (d?.totalPages != null) setTotalPages(d.totalPages);
      if (d?.page != null) setPage(d.page);
      setFresh(true);
      setTimeout(() => setFresh(false), 900);
    } catch {
      if (id === reqId.current) showToast(`Failed to load ${p.title.toLowerCase()}`, 'error');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, [p.basePath, p.title, filter, search, sort, from, to, page, limit]);

  // every filter change goes through the API; search is debounced
  useEffect(() => {
    const t = setTimeout(load, search ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  // reset to page 1 when any filter changes (not on mount / tab revisit)
  useOnChange(`${filter}|${search}|${sort}|${from}|${to}|${limit}`, () => setPage(1));

  const filtersActive = search !== '' || filter !== 'all' || sort !== 'default' || from !== '' || to !== '';
  function resetFilters() { setSearch(''); setFilter('all'); setSort('default'); setFrom(''); setTo(''); setPage(1); }

  function openAdd() {
    setEditing(null);
    setForm({ name: '', sort_order: '' });
    setError('');
    setOpen(true);
  }

  function openEdit(r: MasterRow) {
    setEditing(r);
    setForm({ name: r.name, sort_order: r.sort_order != null ? String(r.sort_order) : '' });
    setError('');
    setOpen(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) { setError('Name is required'); return; }

    const body: Record<string, unknown> = { name };
    if (p.hasSortOrder && form.sort_order !== '') body.sort_order = Number(form.sort_order);

    setSaving(true);
    try {
      const res = editing ? await api.put(`${p.basePath}/${editing.id}`, body) : await api.post(p.basePath, body);
      if (res?.error) { setError(res.error.message || 'Failed to save'); return; }
      showToast(editing ? `${p.singular} updated` : `${p.singular} added`);
      setOpen(false);
      applyChange(editing, res.success.data as MasterRow);
    } catch {
      setError('Failed to save');
    } finally {
      setSaving(false);
    }
  }

  // Apply a server-confirmed change to local state without a full page reload.
  function applyChange(prev: MasterRow | null, next: MasterRow | null) {
    setCounts(c => bump(c, prev ? stateOf(prev) : null, next ? stateOf(next) : null));

    const stillVisible = next && matchesFilter(next, filter);

    if (next && prev && next.id === prev.id && stillVisible) {
      // in-place update (toggle, edit) — just swap the row, no reload
      setRows(rs => rs.map(x => (x.id === next.id ? { ...x, ...next } : x)));
    } else if (next && prev && next.id === prev.id && !stillVisible) {
      // row no longer matches current filter — animate out, then silently reload
      const id = prev.id;
      setLeaving(s => new Set(s).add(id));
      setTimeout(() => {
        setRows(rs => rs.filter(x => x.id !== id));
        setLeaving(s => { const n = new Set(s); n.delete(id); return n; });
        load();
      }, 560);
    } else if (prev && !next) {
      // delete — animate out then reload
      const id = prev.id;
      setLeaving(s => new Set(s).add(id));
      setTimeout(() => {
        setRows(rs => rs.filter(x => x.id !== id));
        setLeaving(s => { const n = new Set(s); n.delete(id); return n; });
        load();
      }, 560);
    } else {
      // create — reload to get correct page position
      load();
    }
  }

  async function act(r: MasterRow, fn: () => Promise<any>, okMsg: string, failMsg: string, makeNext: (saved: MasterRow) => MasterRow) {
    setBusyId(r.id);
    try {
      const res = await fn();
      if (res?.error) { showToast(res.error.message || failMsg, 'error'); return; }
      showToast(okMsg);
      applyChange(r, makeNext({ ...r, ...(res?.success?.data || {}) }));
    } catch {
      showToast(failMsg, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function toggle(r: MasterRow) {
    const target = !r.is_active;
    setOptimistic(o => ({ ...o, [r.id]: target })); // knob moves right away
    setBusyId(r.id);
    try {
      const res = await api.patch(`${p.basePath}/${r.id}/status`, { is_active: target });
      if (res?.error) { showToast(res.error.message || 'Failed to update status', 'error'); return; }
      showToast(target ? `${r.name} activated` : `${r.name} deactivated`);
      applyChange(r, { ...r, ...(res?.success?.data || {}) });
    } catch {
      showToast('Failed to update status', 'error');
    } finally {
      setOptimistic(o => { const n = { ...o }; delete n[r.id]; return n; }); // falls back to real state (reverts on failure)
      setBusyId(null);
    }
  }

  const restore = (r: MasterRow) =>
    act(r, () => api.patch(`${p.basePath}/${r.id}/restore`, {}),
      `${r.name} restored (inactive, switch it on to use)`, 'Failed to restore', s => ({ ...s, is_deleted: false, is_active: false }));


  // delete goes through a ConfirmDialog instead of window.confirm
  function remove(r: MasterRow) {
    setConfirmRow(r);
  }
  async function confirmRemove() {
    const r = confirmRow;
    if (!r) return;
    await act(r, () => api.delete(`${p.basePath}/${r.id}`), `${p.singular} deleted`, 'Failed to delete', s => ({ ...s, is_deleted: true, is_active: false }));
    setConfirmRow(null);
  }

  const stats = [
    { key: 'all', text: `Total ${p.title.toLowerCase()}`, icon: Layers, tone: 'primary' },
    { key: 'active', text: 'Active', icon: CheckCircle2, tone: 'success' },
    { key: 'inactive', text: 'Inactive', icon: PauseCircle, tone: 'warning' },
    { key: 'deleted', text: 'Deleted', icon: Archive, tone: 'danger' },
  ] as const;

  const colCount = p.hasSortOrder ? 6 : 5;
  const dateActive = from !== '' || to !== '';

  const pageItems = Array.from({ length: totalPages }, (_, i) => i + 1)
    .filter(n => n === 1 || n === totalPages || Math.abs(n - page) <= 1)
    .reduce<(number | 'dots')[]>((acc, n, i, arr) => {
      if (i > 0 && n - (arr[i - 1] as number) > 1) acc.push('dots');
      acc.push(n);
      return acc;
    }, []);

  return (
    <div>
      <style>{`
        @keyframes mmSlide{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}
        @keyframes mmRowIn{0%{opacity:0;transform:translateY(-8px);background:var(--color-success-soft)}60%{background:var(--color-success-soft)}100%{opacity:1;transform:none;background:transparent}}
        @keyframes mmRowLoad{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
        @keyframes mmRowOut{0%{opacity:1;transform:none;background:var(--color-danger-soft)}45%{opacity:0;transform:translateX(28px);background:var(--color-danger-soft)}100%{opacity:0;transform:translateX(28px)}}
        @keyframes mmCellCollapse{0%,45%{max-height:52px;padding-top:.75rem;padding-bottom:.75rem}100%{max-height:0;padding-top:0;padding-bottom:0}}
        .mm-row-in{animation:mmRowIn .6s cubic-bezier(.2,.8,.2,1)}
        .mm-row-out{animation:mmRowOut .56s ease-in forwards;pointer-events:none}
        .mm-row-out td{overflow:hidden;animation:mmCellCollapse .56s ease-in forwards}
        .mm-row-out td>*{max-height:inherit}
        .mm-row-load{animation:mmRowLoad .35s cubic-bezier(.2,.8,.2,1) both}
      `}</style>

      <PageHeader
        title={p.title}
        subtitle={`Manage the ${p.title.toLowerCase()} used across products and billing`}
        actions={<Button icon={Plus} onClick={openAdd}>Add {p.singular.toLowerCase()}</Button>}
      />

      <PageBody>
        {/* KPI tiles double as quick filters */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map(({ key, text, icon, tone }) => (
            <StatCard
              key={key}
              label={text}
              icon={icon}
              tone={tone}
              value={<CountUp value={counts[key]} />}
              onClick={() => setFilter(key)}
              className={cn(
                'transition-all duration-200 active:scale-[.98]',
                filter === key && 'border-primary ring-2 ring-primary/15',
              )}
            />
          ))}
        </div>

        <Card padding="none" className="relative overflow-hidden">
          {/* thin progress bar while any request is running */}
          <div className={cn('absolute top-0 inset-x-0 h-0.5 overflow-hidden z-20 transition-opacity duration-200', !loading && 'opacity-0')}>
            <div className="h-full w-1/3 bg-primary animate-[mmSlide_1s_ease-in-out_infinite]" />
          </div>

          {/* Toolbar */}
          <div className="px-4 sm:px-5 pt-4 pb-3 space-y-3 border-b border-line-soft">
            <div className="flex flex-col xl:flex-row xl:items-center gap-3">
              <Segmented<Filter>
                value={filter}
                onChange={setFilter}
                className="self-start"
                options={(['all', 'active', 'inactive', 'deleted'] as Filter[]).map(f => ({
                  value: f,
                  label: f.charAt(0).toUpperCase() + f.slice(1),
                  count: counts[f],
                }))}
              />
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 xl:ml-auto w-full xl:w-auto">
                <SearchInput
                  value={search}
                  onChange={setSearch}
                  placeholder={`Search ${p.title.toLowerCase()}…`}
                  inputSize="sm"
                  wrapperClassName="flex-1 sm:min-w-56"
                />
                <div className="flex items-center gap-2">
                  <Select
                    compact
                    searchable={false}
                    value={sort}
                    onChange={v => setSort(v as Sort)}
                    options={SORT_OPTIONS}
                    className="flex-1 sm:w-44"
                  />
                  <Button
                    size="sm"
                    variant={showAdvanced || dateActive ? 'soft' : 'secondary'}
                    icon={SlidersHorizontal}
                    onClick={() => setShowAdvanced(v => !v)}
                    className="h-9"
                    aria-expanded={showAdvanced}
                  >
                    Dates
                    {dateActive && <span className="w-1.5 h-1.5 rounded-full bg-primary tf-fade-in" />}
                  </Button>
                  {filtersActive && (
                    <Button size="sm" variant="ghost" icon={X} onClick={resetFilters} className="h-9 tf-fade-in">
                      Reset
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* collapsible date range: animates height via grid rows */}
            <div className={cn('grid transition-all duration-300 ease-out', showAdvanced ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0')}>
              <div className="overflow-hidden">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:max-w-xl gap-3 pt-1 pb-1">
                  <Field label="Created from">
                    <DatePicker value={from} max={to || undefined} onChange={setFrom} placeholder="From date" />
                  </Field>
                  <Field label="Created to">
                    <DatePicker value={to} min={from || undefined} onChange={setTo} placeholder="To date" />
                  </Field>
                </div>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="relative">
            <div
              className={cn(
                'absolute inset-0 z-10 bg-surface/60 backdrop-blur-[1px] flex items-center justify-center transition-opacity duration-200',
                loading && rows.length > 0 ? 'opacity-100' : 'opacity-0 pointer-events-none',
              )}
            >
              <Spinner className="w-7 h-7" />
            </div>
            <TableWrap flush className="[&_table]:table-fixed [&_table]:min-w-[640px]">
              <THead>
                <Th className="w-14 pl-5">#</Th>
                <Th>Name</Th>
                {p.hasSortOrder && <Th className="w-24">Order</Th>}
                <Th className="w-32">Status</Th>
                <Th className="w-24">Active</Th>
                <Th align="right" className="w-36 pr-5">Actions</Th>
              </THead>
              <TBody>
                {loading && rows.length === 0 ? (
                  <TEmpty colSpan={colCount}>
                    <div className="py-16 flex flex-col items-center gap-3">
                      <Spinner className="w-7 h-7" />
                      <span className="text-sm text-muted">Loading {p.title.toLowerCase()}…</span>
                    </div>
                  </TEmpty>
                ) : rows.length === 0 ? (
                  <TEmpty colSpan={colCount}>
                    <EmptyState
                      icon={Inbox}
                      title={`No ${p.title.toLowerCase()} found`}
                      description={!filtersActive ? `Add your first ${p.singular.toLowerCase()} to use it in products.` : 'Try another filter or search.'}
                      action={!filtersActive
                        ? <Button icon={Plus} onClick={openAdd}>Add {p.singular.toLowerCase()}</Button>
                        : <Button variant="secondary" icon={X} onClick={resetFilters}>Reset filters</Button>}
                    />
                  </TEmpty>
                ) : rows.map((r, i) => {
                  const busy = busyId === r.id;
                  const state = stateOf(r);
                  return (
                    <tr
                      key={r.id}
                      className={cn(
                        'hover:bg-soft transition-colors',
                        leaving.has(r.id) ? 'mm-row-out' : flash[r.id] === 'create' ? 'mm-row-in' : fresh ? 'mm-row-load' : '',
                      )}
                      style={fresh && !leaving.has(r.id) && !flash[r.id] ? { animationDelay: `${Math.min(i, 12) * 35}ms` } : undefined}
                    >
                      <Td className="pl-5 text-xs text-faint tabular-nums">{(page - 1) * limit + i + 1}</Td>
                      <Td>
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={cn(
                              'w-8 h-8 rounded-lg flex items-center justify-center text-xs font-semibold shrink-0 transition-colors duration-300',
                              state === 'active' ? 'bg-primary-soft text-primary' : 'bg-subtle text-faint',
                            )}
                          >
                            {r.name.charAt(0).toUpperCase()}
                          </span>
                          <span className={cn('truncate font-medium transition-colors duration-300', state === 'active' ? 'text-ink' : 'text-muted')}>
                            {r.name}
                          </span>
                        </div>
                      </Td>
                      {p.hasSortOrder && <Td className="text-muted tabular-nums">{r.sort_order}</Td>}
                      <Td><StatusBadge status={state} /></Td>
                      <Td>
                        {r.is_deleted
                          ? <span className="text-xs text-faint">—</span>
                          : <RowSwitch on={optimistic[r.id] ?? r.is_active} busy={busy} onClick={() => toggle(r)} title={r.is_active ? 'Deactivate' : 'Activate'} />}
                      </Td>
                      <Td align="right" className="pr-5">
                        <div className="flex items-center justify-end gap-1">
                          {r.is_deleted ? (
                            <Button size="xs" variant="soft" icon={Undo2} loading={busy} onClick={() => restore(r)}>
                              Restore
                            </Button>
                          ) : (
                            <>
                              <IconButton size="sm" icon={Pencil} label="Edit" disabled={busy} onClick={() => openEdit(r)} />
                              <IconButton size="sm" variant="danger" icon={Trash2} label="Delete" disabled={busy} onClick={() => remove(r)} />
                            </>
                          )}
                        </div>
                      </Td>
                    </tr>
                  );
                })}
              </TBody>
            </TableWrap>
          </div>

          {/* Pagination */}
          <div className="px-4 sm:px-5 py-3 border-t border-line-soft bg-soft flex items-center justify-between flex-wrap gap-3">
            <span className="text-xs text-muted">
              Showing <span className="font-semibold text-ink tabular-nums">{rows.length ? (page - 1) * limit + 1 : 0}–{(page - 1) * limit + rows.length}</span> of <span className="font-semibold text-ink tabular-nums">{total}</span>
            </span>
            <div className="flex items-center gap-4 flex-wrap">
              <div className="flex items-center gap-2 text-xs text-muted">
                <span className="whitespace-nowrap">Rows per page</span>
                <Select
                  compact
                  searchable={false}
                  value={String(limit)}
                  onChange={v => setLimit(Number(v))}
                  options={PAGE_SIZE_OPTIONS.map(n => ({ value: String(n), label: String(n) }))}
                  className="w-20"
                />
              </div>
              {total > 0 && (
                <div className="flex items-center gap-1">
                  <IconButton size="sm" icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => setPage(x => Math.max(1, x - 1))} />
                  {pageItems.map((n, i) =>
                    n === 'dots' ? (
                      <span key={`d${i}`} className="px-1 text-xs text-faint">…</span>
                    ) : (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setPage(n)}
                        aria-current={page === n ? 'page' : undefined}
                        className={cn(
                          'min-w-7 h-7 px-1.5 rounded-md text-xs font-medium tabular-nums transition-all duration-200 active:scale-90',
                          page === n ? 'bg-primary text-white shadow-sm' : 'text-muted hover:bg-subtle hover:text-ink',
                        )}
                      >
                        {n}
                      </button>
                    ),
                  )}
                  <IconButton size="sm" icon={ChevronRight} label="Next page" disabled={page >= totalPages} onClick={() => setPage(x => Math.min(totalPages, x + 1))} />
                </div>
              )}
            </div>
          </div>
        </Card>
      </PageBody>

      <Modal
        open={open}
        onClose={() => !saving && setOpen(false)}
        title={editing ? `Edit ${p.singular.toLowerCase()}` : `Add ${p.singular.toLowerCase()}`}
        description={editing ? `Rename or reorder "${editing.name}".` : `Create a new ${p.singular.toLowerCase()} for your products.`}
        icon={editing ? Pencil : Plus}
        size="md"
        footer={
          <>
            <Button variant="secondary" disabled={saving} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="master-form" loading={saving}>{saving ? 'Saving…' : editing ? 'Save changes' : `Add ${p.singular.toLowerCase()}`}</Button>
          </>
        }
      >
        <form id="master-form" onSubmit={save} className="space-y-4">
          <Field label="Name" required error={error || undefined}>
            <Input
              autoFocus
              value={form.name}
              invalid={!!error}
              placeholder={`${p.singular} name`}
              onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
            />
          </Field>
          {p.hasSortOrder && (
            <Field label="Display order" hint="Lower numbers appear first.">
              <Input
                type="number"
                min={0}
                value={form.sort_order}
                className="tabular-nums"
                onChange={e => setForm(f => ({ ...f, sort_order: e.target.value }))}
              />
            </Field>
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={!!confirmRow}
        onClose={() => setConfirmRow(null)}
        onConfirm={confirmRemove}
        loading={!!confirmRow && busyId === confirmRow.id}
        title={`Delete ${p.singular.toLowerCase()}?`}
        message={confirmRow ? <>&ldquo;{confirmRow.name}&rdquo; will be moved to Deleted. Existing products keep their value, and you can restore it later.</> : null}
        confirmLabel="Delete"
      />
    </div>
  );
}

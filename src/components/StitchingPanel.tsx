'use client';
import { Scissors, History } from 'lucide-react';
import { CartItem, CartStoreHook, PieceMeasurement, useCartStore } from '../store/cartStore';
import { MEASUREMENT_FIELDS, MeasurementKey, StitchingSuggestion } from '../types';
import { formatDate, cn } from '../lib/utils';
import { Input, Checkbox, Switch, Field } from './ui';

/** Small animated on/off switch. */
export function StitchingSwitch({ item, store = useCartStore }: { item: CartItem; store?: CartStoreHook }) {
  const setStitching = store(s => s.setStitching);
  const on = item.stitching;
  return (
    <div className="mt-2">
      <Switch
        size="sm"
        checked={on}
        onChange={v => setStitching(item.variant_id, v)}
        label={
          <span className={cn('inline-flex items-center gap-1 text-[13px] font-medium transition-colors duration-200', on ? 'text-primary' : 'text-muted')}>
            <Scissors className="w-3.5 h-3.5" /> Stitching
          </span>
        }
      />
    </div>
  );
}

function suggestionToValues(s: StitchingSuggestion): Record<MeasurementKey, string> {
  return Object.fromEntries(
    MEASUREMENT_FIELDS.map(f => [f.key, s[f.key] != null ? String(Number(s[f.key])) : ''])
  ) as Record<MeasurementKey, string>;
}

function matchesSuggestion(p: PieceMeasurement, s: StitchingSuggestion) {
  const v = suggestionToValues(s);
  return MEASUREMENT_FIELDS.every(f => (Number(p.values[f.key]) || 0) === (Number(v[f.key]) || 0));
}

/** Expanding panel under a cart row: one measurement form per piece (qty). */
/** Default label when none is typed: "<customer name> Stitching <n>" (n counts stitched pieces across the bill). */
export function defaultStitchLabel(customerName: string, n: number) {
  return `${customerName.trim() || 'Customer'} Stitching ${n}`;
}

const smallLabel = 'block text-xs font-medium text-muted mb-1';

export default function StitchingPanel({ item, suggestions, customerName, startNo, store = useCartStore }: {
  item: CartItem; suggestions: StitchingSuggestion[]; customerName: string; startNo: number; store?: CartStoreHook;
}) {
  const updatePiece = store(s => s.updatePiece);
  const open = item.stitching;

  return (
    <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
      <div className="overflow-hidden min-h-0">
        <div className="pt-3 space-y-2.5">
          {item.measurements.map((piece, idx) => {
            const isSame = idx > 0 && piece.same_as_first;
            return (
              <div key={idx} className="rounded-xl border border-line bg-surface p-3.5">
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <p className="text-[13px] font-semibold text-ink">
                    {item.qty > 1 ? `Piece ${idx + 1} of ${item.qty}` : 'Measurements'}{' '}
                    <span className="font-normal text-muted">(inches)</span>
                  </p>
                  <div className="flex items-center gap-4 flex-wrap">
                    {idx > 0 && (
                      <Checkbox
                        checked={piece.same_as_first}
                        onChange={e => updatePiece(item.variant_id, idx, { same_as_first: e.target.checked })}
                        label="Same as piece 1"
                      />
                    )}
                    <label className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-2">
                      Price
                      <Input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="1"
                        inputSize="sm"
                        prefix="₹"
                        wrapperClassName="w-28"
                        className="text-right font-semibold tabular-nums"
                        value={piece.price}
                        onFocus={e => e.target.select()}
                        onChange={e => updatePiece(item.variant_id, idx, { price: e.target.value })}
                        onBlur={e => { if (e.target.value === '' || Number(e.target.value) < 0) updatePiece(item.variant_id, idx, { price: '0' }); }}
                      />
                    </label>
                  </div>
                </div>

                <div className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${isSame ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'}`}>
                  <div className="overflow-hidden min-h-0">
                    {suggestions.length > 0 && (
                      <div className="mt-3">
                        <p className="text-xs font-medium text-muted mb-1.5 flex items-center gap-1">
                          <History className="w-3.5 h-3.5" /> Saved for this customer
                        </p>
                        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
                          {suggestions.map(s => {
                            const active = matchesSuggestion(piece, s);
                            return (
                              <button
                                key={s.id}
                                type="button"
                                title={MEASUREMENT_FIELDS.filter(f => s[f.key] != null).map(f => `${f.label}: ${Number(s[f.key])}`).join('\n')}
                                onClick={() => updatePiece(item.variant_id, idx, {
                                  values: suggestionToValues(s),
                                  label: s.label,
                                  label_touched: true,
                                })}
                                className={cn(
                                  'shrink-0 text-left px-3 py-1.5 rounded-lg border text-xs transition-all duration-150 active:scale-95',
                                  active ? 'border-primary bg-primary-soft ring-1 ring-primary-line' : 'border-line bg-soft hover:border-primary-line',
                                )}
                              >
                                <span className={cn('block font-semibold', active ? 'text-primary' : 'text-ink')}>{s.label}</span>
                                <span className="block text-[11px] text-muted">
                                  {s.label !== s.product_name && s.product_name ? `${s.product_name} · ` : ''}{s.date ? formatDate(s.date) : s.invoice_no}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-3">
                      <label className="block col-span-2 sm:col-span-1">
                        <span className={smallLabel}>Label</span>
                        <Input
                          inputSize="sm"
                          value={piece.label_touched ? piece.label : defaultStitchLabel(customerName, startNo + idx)}
                          onChange={e => updatePiece(item.variant_id, idx, { label: e.target.value.slice(0, 60), label_touched: true })}
                          placeholder={defaultStitchLabel(customerName, startNo + idx)}
                          className="font-medium"
                        />
                      </label>
                      {MEASUREMENT_FIELDS.map(f => (
                        <label key={f.key} className="block">
                          <span className={smallLabel}>{f.label}</span>
                          <Input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="200"
                            step="0.25"
                            inputSize="sm"
                            className="tabular-nums"
                            value={piece.values[f.key]}
                            onChange={e => updatePiece(item.variant_id, idx, { values: { [f.key]: e.target.value } as Record<MeasurementKey, string> })}
                          />
                        </label>
                      ))}
                    </div>
                    <Field className="mt-2.5">
                      <Input
                        inputSize="sm"
                        value={piece.notes}
                        onChange={e => updatePiece(item.variant_id, idx, { notes: e.target.value.slice(0, 500) })}
                        placeholder="Notes for tailor (optional)"
                      />
                    </Field>
                  </div>
                </div>

                <div className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${isSame ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                  <div className="overflow-hidden min-h-0">
                    <p className="mt-2 text-xs text-muted">Uses piece 1 measurements. Untick to enter different ones.</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

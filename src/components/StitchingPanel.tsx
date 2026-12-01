'use client';
import { Scissors, History, Copy } from 'lucide-react';
import { CartItem, CartStoreHook, PieceMeasurement, useCartStore } from '../store/cartStore';
import { MEASUREMENT_FIELDS, MeasurementKey, StitchingSuggestion } from '../types';
import { formatDate } from '../lib/utils';

/** Small animated on/off switch. */
export function StitchingSwitch({ item, store = useCartStore }: { item: CartItem; store?: CartStoreHook }) {
  const setStitching = store(s => s.setStitching);
  const on = item.stitching;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => setStitching(item.variant_id, !on)}
      className={`inline-flex items-center gap-1.5 mt-1.5 px-2 py-1 rounded-full text-[11px] font-bold transition-colors duration-200 ${on ? 'bg-[#f3ecfd] text-[#6b3fc4]' : 'bg-white text-[#798397] border border-[#e5e9f0] hover:text-[#20283b]'}`}
    >
      <span className={`relative w-7 h-4 rounded-full transition-colors duration-200 ${on ? 'bg-[#7c4ddb]' : 'bg-[#d5dbe5]'}`}>
        <span className={`absolute top-0.5 left-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform duration-200 ease-out ${on ? 'translate-x-3' : 'translate-x-0'}`} />
      </span>
      <Scissors className="w-3 h-3" /> Stitching
    </button>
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
              <div key={idx} className="rounded-lg border border-[#e4dcf7] bg-white p-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-bold text-[#6b3fc4] uppercase tracking-wide">
                    {item.qty > 1 ? `Piece ${idx + 1} of ${item.qty}` : 'Measurements'} <span className="normal-case font-semibold text-[#798397]">(inches)</span>
                  </p>
                  <div className="flex items-center gap-3 flex-wrap">
                    {idx > 0 && (
                      <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#20283b] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={piece.same_as_first}
                          onChange={e => updatePiece(item.variant_id, idx, { same_as_first: e.target.checked })}
                          className="w-3.5 h-3.5 accent-[#7c4ddb]"
                        />
                        <Copy className="w-3 h-3 text-[#798397]" /> Same as Piece 1
                      </label>
                    )}
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#20283b]">
                      Price ₹
                      <input
                        type="number"
                        inputMode="decimal"
                        min="0"
                        step="1"
                        value={piece.price}
                        onFocus={e => e.target.select()}
                        onChange={e => updatePiece(item.variant_id, idx, { price: e.target.value })}
                        onBlur={e => { if (e.target.value === '' || Number(e.target.value) < 0) updatePiece(item.variant_id, idx, { price: '0' }); }}
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-[#e5e9f0] text-sm font-semibold text-right tabular-nums focus:outline-none focus:ring-2 focus:ring-[#7c4ddb]/20 focus:border-[#7c4ddb]"
                      />
                    </label>
                  </div>
                </div>

                <div className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${isSame ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'}`}>
                  <div className="overflow-hidden min-h-0">
                    {suggestions.length > 0 && (
                      <div className="mt-2.5">
                        <p className="text-[10px] font-bold text-[#798397] uppercase tracking-wider mb-1 flex items-center gap-1">
                          <History className="w-3 h-3" /> Saved for this customer
                        </p>
                        <div className="flex gap-1.5 overflow-x-auto pb-1">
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
                                className={`shrink-0 text-left px-2.5 py-1.5 rounded-lg border text-xs transition-all duration-150 active:scale-95 ${active ? 'border-[#7c4ddb] bg-[#f3ecfd]' : 'border-[#e5e9f0] bg-[#f9fafb] hover:border-[#7c4ddb]/50'}`}
                              >
                                <span className="block font-bold text-[#20283b]">{s.label}</span>
                                <span className="block text-[10px] text-[#798397]">
                                  {s.label !== s.product_name && s.product_name ? `${s.product_name} · ` : ''}{s.date ? formatDate(s.date) : s.invoice_no}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2.5">
                      <label className="block col-span-2 sm:col-span-1">
                        <span className="block text-[10px] font-semibold text-[#798397] mb-0.5">Label</span>
                        <input
                          value={piece.label_touched ? piece.label : defaultStitchLabel(customerName, startNo + idx)}
                          onChange={e => updatePiece(item.variant_id, idx, { label: e.target.value.slice(0, 60), label_touched: true })}
                          placeholder={defaultStitchLabel(customerName, startNo + idx)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-[#e5e9f0] text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-[#7c4ddb]/20 focus:border-[#7c4ddb]"
                        />
                      </label>
                      {MEASUREMENT_FIELDS.map(f => (
                        <label key={f.key} className="block">
                          <span className="block text-[10px] font-semibold text-[#798397] mb-0.5">{f.label}</span>
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            max="200"
                            step="0.25"
                            value={piece.values[f.key]}
                            onChange={e => updatePiece(item.variant_id, idx, { values: { [f.key]: e.target.value } as Record<MeasurementKey, string> })}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-[#e5e9f0] text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 focus:ring-[#7c4ddb]/20 focus:border-[#7c4ddb]"
                          />
                        </label>
                      ))}
                    </div>
                    <input
                      value={piece.notes}
                      onChange={e => updatePiece(item.variant_id, idx, { notes: e.target.value.slice(0, 500) })}
                      placeholder="Notes for tailor (optional)"
                      className="w-full mt-2 px-2.5 py-2 rounded-lg border border-[#e5e9f0] text-xs focus:outline-none focus:ring-2 focus:ring-[#7c4ddb]/20 focus:border-[#7c4ddb]"
                    />
                  </div>
                </div>

                <div className={`grid transition-[grid-template-rows,opacity] duration-250 ease-out ${isSame ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                  <div className="overflow-hidden min-h-0">
                    <p className="mt-1.5 text-xs text-[#798397]">Uses Piece 1 measurements. Untick to enter different ones.</p>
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

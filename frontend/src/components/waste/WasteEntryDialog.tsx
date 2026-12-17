'use client';

import { Trash2, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { formatRupiah, WASTE_REASON_LABELS } from '@/lib/format';
import { Ingredient, MenuItem, WasteReason } from '@/types';

const REASONS: WasteReason[] = ['EXPIRED', 'SPOILED', 'COOKING_FAILED', 'OTHER'];

function convertPreviewQty(qty: number, fromUnit: string, toUnit: string): number {
  const f = fromUnit.toLowerCase();
  const t = toUnit.toLowerCase();
  if (f === t) return qty;
  if (f === 'gram' && t === 'kg') return qty / 1000;
  if (f === 'kg' && t === 'gram') return qty * 1000;
  if (f === 'ml' && t === 'liter') return qty / 1000;
  if (f === 'liter' && t === 'ml') return qty * 1000;
  return qty;
}

export function WasteEntryDialog({
  open,
  ingredients,
  menus = [],
  onClose,
  onSubmitIngredient,
  onSubmitMenu,
}: {
  open: boolean;
  ingredients: Ingredient[];
  menus?: MenuItem[];
  onClose: () => void;
  onSubmitIngredient: (payload: {
    ingredient_id: string;
    quantity_wasted: number;
    unit?: string;
    reason: WasteReason;
    notes?: string;
  }) => Promise<void>;
  onSubmitMenu?: (payload: {
    menu_id: string;
    portions_wasted: number;
    reason: WasteReason;
    notes?: string;
  }) => Promise<void>;
}) {
  const [mode, setMode] = useState<'ingredient' | 'menu'>('ingredient');
  const [ingredientId, setIngredientId] = useState(ingredients[0]?.id || '');
  const [qty, setQty] = useState('0.5');
  const [menuId, setMenuId] = useState(menus[0]?.id || '');
  const [portions, setPortions] = useState('1');
  const [reason, setReason] = useState<WasteReason>('COOKING_FAILED');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const selectedIng = ingredients.find((i) => i.id === (ingredientId || ingredients[0]?.id));
  const selectedMenu = menus.find((m) => m.id === (menuId || menus[0]?.id));

  const estLossIngredient = selectedIng ? Number(qty || 0) * selectedIng.unit_cost : 0;
  const estLossMenu = selectedMenu
    ? selectedMenu.ingredients.reduce((sum, mi) => {
        const qtyInStock = convertPreviewQty(
          mi.quantity_per_portion * Number(portions || 1),
          mi.unit,
          mi.stock_unit
        );
        return sum + qtyInStock * mi.unit_cost;
      }, 0)
    : 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode === 'menu' && onSubmitMenu && selectedMenu) {
        await onSubmitMenu({
          menu_id: selectedMenu.id,
          portions_wasted: Math.max(1, Number(portions || 1)),
          reason,
          notes: notes.trim(),
        });
      } else {
        const targetId = ingredientId || ingredients[0]?.id;
        const numQty = Number(qty);
        if (!targetId || !numQty || numQty <= 0) return;
        await onSubmitIngredient({
          ingredient_id: targetId,
          quantity_wasted: numQty,
          unit: selectedIng?.unit,
          reason,
          notes: notes.trim(),
        });
      }
      setNotes('');
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-brand-border bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center gap-2.5">
          <div className="rounded-xl bg-red-100 p-2 text-red-700">
            <Trash2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-xl font-extrabold text-brand-ink">Catat Pemborosan Bahan</h3>
            <p className="text-sm text-brand-muted">
              Stok gudang akan otomatis dikurangi dan kerugian food cost langsung terhitung.
            </p>
          </div>
        </div>

        {/* Mode Switcher: Ingredient vs Menu Recipe */}
        {menus.length > 0 && onSubmitMenu && (
          <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-brand-bg p-1 border border-brand-border">
            <button
              type="button"
              onClick={() => setMode('ingredient')}
              className={`min-h-[40px] rounded-lg text-sm font-extrabold transition ${
                mode === 'ingredient' ? 'bg-white text-brand-ink shadow-sm' : 'text-brand-muted'
              }`}
            >
              Per Bahan Baku (Busuk/Exp)
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('menu');
                setReason('COOKING_FAILED');
              }}
              className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-sm font-extrabold transition ${
                mode === 'menu' ? 'bg-white text-brand-ink shadow-sm' : 'text-brand-muted'
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" />
              Per Menu (Gagal Masak)
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {mode === 'ingredient' ? (
            <>
              <div>
                <label className="block text-sm font-bold text-brand-muted mb-1">Bahan Baku</label>
                <select
                  value={ingredientId || ingredients[0]?.id || ''}
                  onChange={(e) => setIngredientId(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-brand-border bg-white px-3 text-base font-bold"
                >
                  {ingredients.map((ing) => (
                    <option key={ing.id} value={ing.id}>
                      {ing.name} (sisa {ing.current_stock} {ing.unit} ·{' '}
                      {formatRupiah(ing.unit_cost)}/{ing.unit})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-brand-muted mb-1">
                    Jumlah Terbuang ({selectedIng?.unit || 'unit'})
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    required
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-brand-border px-3 text-base font-bold"
                  />
                </div>

                <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 flex flex-col justify-center">
                  <span className="text-xs font-bold text-red-700">Estimasi Kerugian</span>
                  <span className="text-lg font-black text-red-800">
                    {formatRupiah(estLossIngredient)}
                  </span>
                </div>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block text-sm font-bold text-brand-muted mb-1">
                  Pilih Menu yang Gagal Masak / Terbuang
                </label>
                <select
                  value={menuId || menus[0]?.id || ''}
                  onChange={(e) => setMenuId(e.target.value)}
                  className="w-full min-h-[46px] rounded-xl border border-brand-border bg-white px-3 text-base font-bold"
                >
                  {menus.map((m) => (
                    <option key={m.id} value={m.id}>
                      [{m.station_code}] {m.name} ({m.ingredients.length} bahan resep)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-brand-muted mb-1">
                    Jumlah Porsi Terbuang
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="20"
                    required
                    value={portions}
                    onChange={(e) => setPortions(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl border border-brand-border px-3 text-base font-bold"
                  />
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 flex flex-col justify-center">
                  <span className="text-xs font-bold text-red-700">
                    Total Kerugian Resep Menu
                  </span>
                  <span className="text-lg font-black text-red-800">
                    {formatRupiah(estLossMenu)}
                  </span>
                </div>
              </div>

              {selectedMenu && selectedMenu.ingredients.length > 0 && (
                <div className="rounded-xl border border-brand-border bg-brand-bg/70 p-3 text-sm">
                  <p className="font-extrabold text-brand-ink mb-1">
                    Bahan yang akan otomatis dikurangi dari stok ({portions} porsi):
                  </p>
                  <ul className="space-y-0.5 text-brand-muted">
                    {selectedMenu.ingredients.map((mi) => (
                      <li key={mi.id}>
                        • {mi.ingredient_name}:{' '}
                        <strong>
                          {Number((mi.quantity_per_portion * Number(portions || 1)).toFixed(2))}{' '}
                          {mi.unit}
                        </strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          )}

          <div>
            <label className="block text-sm font-bold text-brand-muted mb-1.5">Penyebab</label>
            <div className="grid grid-cols-2 gap-2">
              {REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={`min-h-[44px] rounded-xl border px-3 text-sm font-extrabold transition ${
                    reason === r
                      ? 'border-red-500 bg-red-600 text-white'
                      : 'border-brand-border bg-brand-bg text-brand-ink'
                  }`}
                >
                  {WASTE_REASON_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-brand-muted mb-1">
              Catatan (opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Gosong saat jam makan siang / layu di chiller"
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-brand-border px-4 text-base font-bold text-brand-muted"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] rounded-xl bg-red-600 px-5 text-base font-extrabold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Simpan Catatan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

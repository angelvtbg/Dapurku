'use client';

import {
  CheckSquare,
  Minus,
  Plus,
  Search,
  ShoppingBag,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MenuItem, OrderSource } from '@/types';

interface DraftOrderItem {
  key: string;
  menu_id: string;
  quantity: number;
  excluded_ingredient_ids: string[];
}

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const prev = Array.from({ length: n + 1 }, (_, j) => j);
  const curr = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function isOrderedSubsequence(query: string, target: string): boolean {
  let qi = 0;
  for (let ti = 0; ti < target.length && qi < query.length; ti++) {
    if (target[ti] === query[qi]) qi++;
  }
  return qi === query.length;
}

/**
 * Scores how closely a menu matches the search keyword (higher = closer match):
 * Exact name > Name prefix > Word prefix in name > Name substring (earlier pos)
 * > Multi-token name match > Station/code match > Ingredient match > Fuzzy typo match.
 */
function scoreMenuRelevance(menu: MenuItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 1;

  const name = menu.name.toLowerCase();
  const words = name.split(/\s+/).filter(Boolean);
  const code = menu.code.toLowerCase();
  const station = menu.station_code.toLowerCase();
  const tokens = q.split(/\s+/).filter(Boolean);

  let score = 0;

  // 1. Direct name matching
  if (name === q) {
    score = Math.max(score, 1000);
  } else if (name.startsWith(q)) {
    score = Math.max(score, 850 - Math.min(50, name.length - q.length));
  } else {
    const wordPrefixIdx = words.findIndex((w) => w.startsWith(q));
    if (wordPrefixIdx !== -1) {
      score = Math.max(score, 700 - wordPrefixIdx * 20 - Math.min(30, name.length - q.length));
    } else {
      const subIdx = name.indexOf(q);
      if (subIdx !== -1) {
        score = Math.max(score, 560 - subIdx * 3);
      }
    }
  }

  // 2. Multi-word token matching (e.g. "nasi sp" -> "Nasi Goreng Spesial")
  if (tokens.length > 1) {
    let matchedTokens = 0;
    let tokenPoints = 0;
    for (const tok of tokens) {
      if (words.some((w) => w.startsWith(tok))) {
        matchedTokens++;
        tokenPoints += 120;
      } else if (name.includes(tok) || code.includes(tok) || station.includes(tok)) {
        matchedTokens++;
        tokenPoints += 80;
      } else if (menu.ingredients.some((ing) => ing.ingredient_name.toLowerCase().includes(tok))) {
        matchedTokens++;
        tokenPoints += 50;
      }
    }
    if (matchedTokens === tokens.length) {
      score = Math.max(score, 450 + tokenPoints);
    } else if (matchedTokens > 0) {
      score = Math.max(score, tokenPoints);
    }
  }

  // 3. Station & Menu Code matching
  if (station === q) {
    score = Math.max(score, 380);
  } else if (station.startsWith(q)) {
    score = Math.max(score, 320);
  }

  if (code === q) {
    score = Math.max(score, 360);
  } else if (code.startsWith(q)) {
    score = Math.max(score, 300);
  } else if (code.includes(q)) {
    score = Math.max(score, 240);
  }

  // 4. Recipe ingredient matching
  for (const ing of menu.ingredients) {
    const ingName = ing.ingredient_name.toLowerCase();
    const ingWords = ingName.split(/\s+/).filter(Boolean);
    if (ingName === q) {
      score = Math.max(score, 230);
    } else if (ingName.startsWith(q)) {
      score = Math.max(score, 200);
    } else if (ingWords.some((w) => w.startsWith(q))) {
      score = Math.max(score, 175);
    } else if (ingName.includes(q)) {
      score = Math.max(score, 140);
    }
  }

  // 5. Fuzzy typo / shorthand fallback (for queries >= 3 chars)
  if (score === 0 && q.length >= 3) {
    const compactQ = q.replace(/\s+/g, '');
    const compactName = name.replace(/\s+/g, '');
    const maxDist = q.length <= 5 ? 1 : 2;

    let bestDist = Infinity;
    for (const w of [...words, station, code]) {
      const dist = levenshteinDistance(compactQ, w);
      if (dist < bestDist) bestDist = dist;
    }

    if (bestDist <= maxDist) {
      score = 110 - bestDist * 30;
    } else if (isOrderedSubsequence(compactQ, compactName)) {
      score = 70 - Math.min(30, compactName.length - compactQ.length);
    }
  }

  return score;
}

export function CreateOrderDialog({
  open,
  menus,
  onClose,
  onCreate,
}: {
  open: boolean;
  menus: MenuItem[];
  onClose: () => void;
  onCreate: (payload: {
    customer_label: string;
    arrival_estimate?: string;
    source: OrderSource;
    items: { menu_id: string; quantity: number; excluded_ingredient_ids: string[] }[];
  }) => Promise<void>;
}) {
  const activeMenus = useMemo(() => menus.filter((m) => m.active), [menus]);
  const stations = useMemo(
    () => Array.from(new Set(activeMenus.map((m) => m.station_code))),
    [activeMenus]
  );

  const [customerLabel, setCustomerLabel] = useState('');
  const [source, setSource] = useState<OrderSource | ''>('');
  const [minutesAhead, setMinutesAhead] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [stationFilter, setStationFilter] = useState('ALL');
  const [items, setItems] = useState<DraftOrderItem[]>([]);
  const [submitting, setSubmitting] = useState(false);

  // Always reset all inputs to empty when the dialog is opened
  useEffect(() => {
    if (open) {
      setCustomerLabel('');
      setSource('');
      setMinutesAhead(0);
      setItems([]);
      setSearchQuery('');
      setStationFilter('ALL');
    }
  }, [open]);

  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const byStation = activeMenus.filter(
      (m) => stationFilter === 'ALL' || m.station_code === stationFilter
    );

    if (!q) {
      return [...byStation].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    }

    return byStation
      .map((menu) => ({
        menu,
        score: scoreMenuRelevance(menu, q),
        matchIndex: menu.name.toLowerCase().indexOf(q),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const idxA = a.matchIndex === -1 ? 999 : a.matchIndex;
        const idxB = b.matchIndex === -1 ? 999 : b.matchIndex;
        if (idxA !== idxB) return idxA - idxB;
        if (a.menu.name.length !== b.menu.name.length) {
          return a.menu.name.length - b.menu.name.length;
        }
        return a.menu.name.localeCompare(b.menu.name, 'id');
      })
      .map((entry) => entry.menu);
  }, [activeMenus, searchQuery, stationFilter]);

  if (!open) return null;

  function addMenuToOrder(menu: MenuItem) {
    setItems((prev) => [
      ...prev,
      {
        key: `${menu.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        menu_id: menu.id,
        quantity: 1,
        excluded_ingredient_ids: [],
      },
    ]);
  }

  function removeItemRow(key: string) {
    setItems((prev) => prev.filter((it) => it.key !== key));
  }

  function updateQuantity(key: string, nextQty: number) {
    const clamped = Math.max(1, Math.min(20, nextQty));
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, quantity: clamped } : it)));
  }

  function toggleExcludedIngredient(key: string, ingredientId: string) {
    setItems((prev) =>
      prev.map((it) => {
        if (it.key !== key) return it;
        const exists = it.excluded_ingredient_ids.includes(ingredientId);
        return {
          ...it,
          excluded_ingredient_ids: exists
            ? it.excluded_ingredient_ids.filter((id) => id !== ingredientId)
            : [...it.excluded_ingredient_ids, ingredientId],
        };
      })
    );
  }

  const canSubmit =
    Boolean(customerLabel.trim()) &&
    Boolean(source) &&
    items.length > 0 &&
    (source !== 'RESERVATION' || minutesAhead >= 5);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit || !source) return;
    setSubmitting(true);
    try {
      const arrivalIso =
        source === 'RESERVATION'
          ? new Date(Date.now() + minutesAhead * 60_000).toISOString()
          : undefined;
      await onCreate({
        customer_label: customerLabel.trim(),
        arrival_estimate: arrivalIso,
        source,
        items: items.map(({ menu_id, quantity, excluded_ingredient_ids }) => ({
          menu_id,
          quantity,
          excluded_ingredient_ids,
        })),
      });
      setCustomerLabel('');
      setSource('');
      setMinutesAhead(0);
      setItems([]);
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-3xl rounded-2xl border border-brand-border bg-white p-6 shadow-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-extrabold text-brand-ink">Tambah Pesanan Baru</h3>
            <p className="text-xs text-brand-muted mt-0.5">
              Cari dan tambahkan menu ke daftar pesanan, lalu centang bahan jika tamu ingin
              mengecualikan bahan tertentu (misal <em>Tanpa Bakso Sapi</em>).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-brand-muted hover:bg-brand-bg hover:text-brand-ink"
            aria-label="Tutup"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-5">
          {/* Guest & Arrival Info */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">
                Label Meja / Antrean
              </label>
              <input
                type="text"
                value={customerLabel}
                onChange={(e) => setCustomerLabel(e.target.value)}
                required
                className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-sm font-semibold"
                placeholder="Contoh: Meja 15 / Walk-In #20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">
                Sumber Pesanan
              </label>
              <select
                value={source}
                onChange={(e) => {
                  const next = e.target.value as OrderSource | '';
                  setSource(next);
                  if (next !== 'RESERVATION') {
                    setMinutesAhead(0);
                  }
                }}
                required
                className="w-full min-h-[44px] rounded-xl border border-brand-border bg-white px-3 text-sm font-semibold"
              >
                <option value="">-- Pilih sumber pesanan --</option>
                <option value="RESERVATION">Reservasi (Terjadwal)</option>
                <option value="WALK_IN">Walk-In (Langsung)</option>
                <option value="MANUAL">Input Manual</option>
              </select>
            </div>
          </div>

          {source === 'RESERVATION' && (
            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">
                Estimasi Tamu Tiba dalam (menit dari sekarang):{' '}
                <span className="text-brand-ink font-extrabold">
                  {minutesAhead > 0 ? `${minutesAhead} menit` : 'Belum diatur (geser min. 5 mnt)'}
                </span>
              </label>
              <input
                type="range"
                min={0}
                max={60}
                value={minutesAhead}
                onChange={(e) => setMinutesAhead(Number(e.target.value))}
                className="w-full accent-teal-500"
              />
            </div>
          )}

          {/* Menu Search & Picker Section */}
          <section className="rounded-2xl border border-brand-border bg-brand-bg/60 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-extrabold uppercase tracking-wide text-brand-ink">
                Cari & Pilih Menu
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['ALL', ...stations].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStationFilter(st)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition ${
                      stationFilter === st
                        ? 'bg-brand-ink text-brand'
                        : 'bg-white text-brand-muted border border-brand-border hover:text-brand-ink'
                    }`}
                  >
                    {st === 'ALL' ? 'Semua' : st}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Ketik nama menu, stasiun, atau bahan (mis. Nasi Goreng, Grill, Bakso)..."
                className="w-full min-h-[44px] rounded-xl border border-brand-border bg-white pl-10 pr-9 text-sm font-semibold text-brand-ink focus:border-brand-dark focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-brand-muted hover:text-brand-ink"
                  aria-label="Hapus pencarian"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            <div className="grid max-h-52 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
              {filteredMenus.length === 0 ? (
                <p className="col-span-full py-4 text-center text-xs font-semibold text-brand-muted">
                  Menu “{searchQuery}” tidak ditemukan.
                </p>
              ) : (
                filteredMenus.map((menu) => (
                  <div
                    key={menu.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-brand-border bg-white px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-brand-ink px-1.5 py-0.5 text-[10px] font-extrabold text-brand">
                          {menu.station_code}
                        </span>
                        <p className="truncate text-sm font-extrabold text-brand-ink">{menu.name}</p>
                      </div>
                      <p className="mt-0.5 text-[11px] font-semibold text-brand-muted">
                        Est. {menu.standard_duration_minutes} mnt
                        {menu.estimated_portions_available !== null
                          ? ` · Stok ~${menu.estimated_portions_available} porsi`
                          : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => addMenuToOrder(menu)}
                      className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-brand px-3 text-xs font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white active:scale-95"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Selected Order Items + Ingredient Exclusions Checklist */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold uppercase tracking-wide text-brand-ink flex items-center gap-1.5">
                <ShoppingBag className="h-4 w-4 text-brand-dark" />
                Daftar Pesanan Dipilih ({items.length} item)
              </label>
              {items.length > 0 && (
                <span className="text-[11px] font-bold text-brand-muted">
                  Total {items.reduce((sum, i) => sum + i.quantity, 0)} porsi
                </span>
              )}
            </div>

            {items.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-brand-border bg-brand-bg/40 px-4 py-8 text-center">
                <p className="text-sm font-bold text-brand-muted">
                  Belum ada menu di daftar pesanan.
                </p>
                <p className="mt-1 text-xs text-brand-muted">
                  Cari menu di atas lalu klik tombol <strong>+ Tambah</strong> untuk memasukkannya
                  ke pesanan.
                </p>
              </div>
            ) : (
              items.map((row) => {
                const selectedMenu = activeMenus.find((m) => m.id === row.menu_id);
                if (!selectedMenu) return null;
                const recipeIngredients = selectedMenu.ingredients || [];

                return (
                  <div
                    key={row.key}
                    className="space-y-3 rounded-2xl border border-brand-border bg-brand-bg/50 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-brand-ink px-2 py-0.5 text-[11px] font-extrabold text-brand">
                          {selectedMenu.station_code}
                        </span>
                        <h4 className="text-sm font-black text-brand-ink">{selectedMenu.name}</h4>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="inline-flex items-center rounded-xl border border-brand-border bg-white p-0.5">
                          <button
                            type="button"
                            onClick={() => updateQuantity(row.key, row.quantity - 1)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-brand-ink hover:bg-brand-bg"
                            aria-label="Kurangi jumlah"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="min-w-[32px] text-center text-sm font-black tabular-nums">
                            {row.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(row.key, row.quantity + 1)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-brand-ink hover:bg-brand-bg"
                            aria-label="Tambah jumlah"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItemRow(row.key)}
                          className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                          title="Hapus menu dari pesanan"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Checklist Options Derived Directly From Menu Ingredients */}
                    <div className="rounded-xl border border-brand-border bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <span className="text-[11px] font-extrabold uppercase tracking-wide text-brand-muted">
                          Opsi Catatan (Centang bahan yang TIDAK dipakai):
                        </span>
                        {row.excluded_ingredient_ids.length > 0 && (
                          <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-extrabold text-red-700">
                            {row.excluded_ingredient_ids.length} bahan dikecualikan
                          </span>
                        )}
                      </div>

                      {recipeIngredients.length === 0 ? (
                        <p className="text-xs text-brand-muted">
                          Menu ini belum memiliki daftar bahan resep.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {recipeIngredients.map((ing) => {
                            const checked = row.excluded_ingredient_ids.includes(ing.ingredient_id);
                            return (
                              <button
                                key={ing.ingredient_id}
                                type="button"
                                onClick={() =>
                                  toggleExcludedIngredient(row.key, ing.ingredient_id)
                                }
                                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                                  checked
                                    ? 'border-red-500 bg-red-600 text-white shadow-sm'
                                    : 'border-brand-border bg-brand-bg text-brand-ink hover:border-brand-dark'
                                }`}
                              >
                                {checked ? (
                                  <CheckSquare className="h-4 w-4 shrink-0" />
                                ) : (
                                  <Square className="h-4 w-4 shrink-0 text-brand-muted" />
                                )}
                                <span>Tanpa {ing.ingredient_name}</span>
                                <span
                                  className={`text-[10px] font-bold ${
                                    checked ? 'text-red-100' : 'text-brand-muted'
                                  }`}
                                >
                                  ({ing.quantity_per_portion} {ing.unit})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </section>

          <div className="flex justify-end gap-2 border-t border-brand-border pt-4">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-brand-border px-4 text-sm font-bold text-brand-muted"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting || !canSubmit}
              className="min-h-[46px] rounded-xl bg-brand px-5 text-sm font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {submitting
                ? 'Menyimpan...'
                : !customerLabel.trim() || !source
                  ? 'Lengkapi Data Pesanan'
                  : items.length === 0
                    ? 'Tambahkan Menu Terlebih Dahulu'
                    : source === 'RESERVATION' && minutesAhead < 5
                      ? 'Atur Estimasi Tamu Tiba'
                      : `Kirim ke Antrean (${items.length} item)`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
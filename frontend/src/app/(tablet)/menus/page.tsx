'use client';

import {
  AlertTriangle,
  ChefHat,
  Plus,
  Save,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { Ingredient, KitchenStation, MenuItem } from '@/types';

const RECIPE_UNITS = ['gram', 'kg', 'ml', 'liter', 'pcs'];

interface RecipeDraftRow {
  ingredient_id: string;
  quantity_per_portion: number;
  unit: string;
  is_removable: boolean;
}

export default function MenusPage() {
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [stations, setStations] = useState<KitchenStation[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Add Menu form
  const [newName, setNewName] = useState('');
  const [newStationId, setNewStationId] = useState('');
  const [newDuration, setNewDuration] = useState(10);
  const [newBuffer, setNewBuffer] = useState(2);

  // Recipe Modal
  const [editingRecipeMenu, setEditingRecipeMenu] = useState<MenuItem | null>(null);
  const [recipeRows, setRecipeRows] = useState<RecipeDraftRow[]>([]);
  const [savingRecipe, setSavingRecipe] = useState(false);

  const load = useCallback(async () => {
    await api.ensureLocalDemoSession();
    const [mRes, sRes, iRes] = await Promise.all([
      api.getMenus(),
      api.getStations(),
      api.getIngredients(),
    ]);
    setMenus(mRes.menus);
    setStations(sRes.stations);
    setIngredients(iRes.ingredients);
    if (!newStationId && sRes.stations[0]) {
      setNewStationId(sRes.stations[0].id);
    }
  }, [newStationId]);

  useEffect(() => {
    load();
  }, [load]);

  function notify(msg: string) {
    setMessage(msg);
    setTimeout(() => setMessage((cur) => (cur === msg ? null : cur)), 4000);
  }

  async function handleSaveMenu(m: MenuItem) {
    setSavingId(m.id);
    try {
      await api.updateMenu(m.id, {
        name: m.name,
        station_id: m.station_id,
        standard_duration_minutes: m.standard_duration_minutes,
        prep_buffer_minutes: m.prep_buffer_minutes,
        active: m.active,
      });
      await load();
      notify(`Menu "${m.name}" diperbarui — jadwal antrean aktif dihitung ulang.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui menu');
    } finally {
      setSavingId(null);
    }
  }

  async function handleCreateMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newStationId) return;
    try {
      const res = await api.createMenu({
        name: newName.trim(),
        station_id: newStationId,
        standard_duration_minutes: newDuration,
        prep_buffer_minutes: newBuffer,
      });
      setNewName('');
      await load();
      notify(
        `Menu "${res.menu.name}" ditambahkan. Klik "Atur Bahan & Satuan" untuk melengkapi resep bahannya.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menambah menu');
    }
  }

  function openRecipeEditor(menu: MenuItem) {
    setEditingRecipeMenu(menu);
    setRecipeRows(
      menu.ingredients.map((mi) => ({
        ingredient_id: mi.ingredient_id,
        quantity_per_portion: mi.quantity_per_portion,
        unit: mi.unit,
        is_removable: mi.is_removable,
      }))
    );
  }

  function addRecipeRow() {
    const usedIds = new Set(recipeRows.map((r) => r.ingredient_id));
    const candidate = ingredients.find((i) => !usedIds.has(i.id)) || ingredients[0];
    if (!candidate) return;
    const defaultUnit =
      candidate.unit === 'kg' ? 'gram' : candidate.unit === 'liter' ? 'ml' : candidate.unit;
    setRecipeRows((prev) => [
      ...prev,
      {
        ingredient_id: candidate.id,
        quantity_per_portion: defaultUnit === 'pcs' ? 1 : 50,
        unit: defaultUnit,
        is_removable: true,
      },
    ]);
  }

  async function saveRecipe() {
    if (!editingRecipeMenu) return;
    // Deduplicate by ingredient_id
    const seen = new Set<string>();
    const cleanRows = recipeRows.filter((r) => {
      if (!r.ingredient_id || r.quantity_per_portion <= 0 || seen.has(r.ingredient_id)) return false;
      seen.add(r.ingredient_id);
      return true;
    });

    setSavingRecipe(true);
    try {
      await api.updateMenuIngredients(editingRecipeMenu.id, cleanRows);
      await load();
      notify(
        `Daftar bahan & satuan untuk "${editingRecipeMenu.name}" tersimpan dan tersinkronisasi dengan stok & ceklis pemesanan.`
      );
      setEditingRecipeMenu(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan resep bahan');
    } finally {
      setSavingRecipe(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-brand-ink flex items-center gap-2">
          <UtensilsCrossed className="h-6 w-6 text-brand-dark" />
          Menu, Daftar Bahan &amp; Satuan Pengukuran
        </h1>
        <p className="text-sm text-brand-muted">
          Setiap menu terhubung langsung dengan daftar bahan baku &amp; satuannya. Saat pesanan
          selesai, stok bahan otomatis berkurang (dan bahan yang dicentang &ldquo;Tanpa ...&rdquo;
          otomatis dilewati).
        </p>
      </div>

      {message && (
        <div className="rounded-xl bg-brand-ink px-4 py-2.5 text-sm font-bold text-brand">
          {message}
        </div>
      )}

      {/* Add Menu Card */}
      <form
        onSubmit={handleCreateMenu}
        className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm"
      >
        <h2 className="text-sm font-extrabold uppercase tracking-wide text-brand-muted mb-3">
          Tambah Menu Baru
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
          <div className="sm:col-span-4">
            <label className="block text-xs font-bold text-brand-muted mb-1">Nama Menu</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Ribeye Steak"
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-sm font-semibold"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-bold text-brand-muted mb-1">Stasiun Dapur</label>
            <select
              value={newStationId}
              onChange={(e) => setNewStationId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-brand-border bg-white px-3 text-sm font-semibold"
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.code}] {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-brand-muted mb-1">Durasi (mnt)</label>
            <input
              type="number"
              min={1}
              max={120}
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-sm font-bold"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-xs font-bold text-brand-muted mb-1">Buffer</label>
            <input
              type="number"
              min={0}
              max={30}
              value={newBuffer}
              onChange={(e) => setNewBuffer(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-sm font-bold"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white"
            >
              <Plus className="h-4 w-4" />
              Tambah
            </button>
          </div>
        </div>
      </form>

      {/* Menu Cards with Synced Ingredients & Units */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {menus.map((m) => (
          <article
            key={m.id}
            className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-lg font-black text-brand-ink">{m.name}</h3>
                  <span className="rounded-lg bg-brand-ink px-2 py-0.5 text-[11px] font-extrabold text-brand">
                    {m.station_code}
                  </span>
                  {!m.active && (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                      Nonaktif
                    </span>
                  )}
                </div>
                <p className="text-xs text-brand-muted mt-0.5">Kode: {m.code}</p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {m.estimated_portions_available !== null && (
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                      m.has_low_stock_ingredient
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    Stok ~{m.estimated_portions_available} porsi
                  </span>
                )}
              </div>
            </div>

            {/* Duration & Station Controls */}
            <div className="grid grid-cols-12 gap-2 items-end rounded-xl bg-brand-bg/70 p-3 border border-brand-border">
              <div className="col-span-5">
                <label className="block text-[11px] font-bold text-brand-muted mb-1">Stasiun</label>
                <select
                  value={m.station_id}
                  onChange={(e) =>
                    setMenus((prev) =>
                      prev.map((x) => (x.id === m.id ? { ...x, station_id: e.target.value } : x))
                    )
                  }
                  className="w-full min-h-[38px] rounded-lg border border-brand-border bg-white px-2 text-xs font-bold"
                >
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-brand-muted mb-1">Masak</label>
                <input
                  type="number"
                  min={1}
                  max={120}
                  value={m.standard_duration_minutes}
                  onChange={(e) =>
                    setMenus((prev) =>
                      prev.map((x) =>
                        x.id === m.id
                          ? { ...x, standard_duration_minutes: Math.max(1, Number(e.target.value)) }
                          : x
                      )
                    )
                  }
                  className="w-full min-h-[38px] rounded-lg border border-brand-border bg-white px-2 text-xs font-bold text-center"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[11px] font-bold text-brand-muted mb-1">Buffer</label>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={m.prep_buffer_minutes}
                  onChange={(e) =>
                    setMenus((prev) =>
                      prev.map((x) =>
                        x.id === m.id
                          ? { ...x, prep_buffer_minutes: Math.max(0, Number(e.target.value)) }
                          : x
                      )
                    )
                  }
                  className="w-full min-h-[38px] rounded-lg border border-brand-border bg-white px-2 text-xs font-bold text-center"
                />
              </div>
              <div className="col-span-3">
                <button
                  type="button"
                  disabled={savingId === m.id}
                  onClick={() => handleSaveMenu(m)}
                  className="flex min-h-[38px] w-full items-center justify-center gap-1 rounded-lg bg-brand-ink px-2 text-xs font-extrabold text-brand hover:opacity-90 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan
                </button>
              </div>
            </div>

            {/* Daftar Bahan & Satuan Pengukuran */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-brand-muted">
                  Daftar Bahan per Porsi ({m.ingredients.length} bahan)
                </h4>
                <button
                  type="button"
                  onClick={() => openRecipeEditor(m)}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand/30 px-2.5 py-1 text-xs font-extrabold text-brand-ink hover:bg-brand"
                >
                  <ChefHat className="h-3.5 w-3.5" />
                  Atur Bahan &amp; Satuan
                </button>
              </div>

              {m.ingredients.length === 0 ? (
                <p className="rounded-xl border border-dashed border-brand-border p-3 text-xs text-brand-muted">
                  Belum ada bahan terdaftar. Klik &ldquo;Atur Bahan &amp; Satuan&rdquo; untuk
                  menambahkan.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {m.ingredients.map((mi) => (
                    <span
                      key={mi.id}
                      className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-bold ${
                        mi.is_low_stock
                          ? 'border-amber-300 bg-amber-50 text-amber-950'
                          : 'border-brand-border bg-brand-bg text-brand-ink'
                      }`}
                    >
                      {mi.is_low_stock && <AlertTriangle className="h-3 w-3 text-amber-600" />}
                      <span>{mi.ingredient_name}</span>
                      <span className="font-black text-brand-dark">
                        {mi.quantity_per_portion} {mi.unit}
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      {/* Modal Editor Resep Bahan & Satuan Pengukuran */}
      {editingRecipeMenu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-brand-border bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-black text-brand-ink">
                  Atur Bahan &amp; Satuan — {editingRecipeMenu.name}
                </h3>
                <p className="text-xs text-brand-muted mt-0.5">
                  Tentukan daftar bahan resep per porsi beserta satuan pengukurannya (
                  <code>gram</code>, <code>kg</code>, <code>ml</code>, <code>liter</code>,{' '}
                  <code>pcs</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={addRecipeRow}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-brand px-3 text-xs font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white"
              >
                <Plus className="h-4 w-4" /> Tambah Bahan
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {recipeRows.length === 0 ? (
                <p className="rounded-xl border border-dashed border-brand-border p-4 text-center text-xs text-brand-muted">
                  Belum ada bahan. Klik &ldquo;Tambah Bahan&rdquo;.
                </p>
              ) : (
                recipeRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center rounded-xl border border-brand-border bg-brand-bg/60 p-2.5"
                  >
                    <select
                      value={row.ingredient_id}
                      onChange={(e) =>
                        setRecipeRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, ingredient_id: e.target.value } : r
                          )
                        )
                      }
                      className="col-span-6 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-xs font-bold"
                    >
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} (stok: {ing.current_stock} {ing.unit})
                        </option>
                      ))}
                    </select>

                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      value={row.quantity_per_portion}
                      onChange={(e) =>
                        setRecipeRows((prev) =>
                          prev.map((r, i) =>
                            i === idx
                              ? { ...r, quantity_per_portion: Math.max(0.1, Number(e.target.value)) }
                              : r
                          )
                        )
                      }
                      className="col-span-3 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-center text-xs font-black"
                    />

                    <select
                      value={row.unit}
                      onChange={(e) =>
                        setRecipeRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r))
                        )
                      }
                      className="col-span-2 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-xs font-bold"
                    >
                      {RECIPE_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() => setRecipeRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex items-center justify-center text-red-600 hover:bg-red-50 rounded-lg h-9"
                      title="Hapus bahan dari resep"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRecipeMenu(null)}
                className="min-h-[44px] rounded-xl border border-brand-border px-4 text-sm font-bold text-brand-muted"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingRecipe}
                onClick={saveRecipe}
                className="min-h-[44px] rounded-xl bg-brand-ink px-5 text-sm font-extrabold text-brand hover:opacity-90 disabled:opacity-50"
              >
                {savingRecipe ? 'Menyimpan...' : 'Simpan Resep Bahan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import {
  AlertTriangle,
  ChefHat,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { api } from '@/lib/api';
import { Ingredient, KitchenStation, MenuItem } from '@/types';

const RECIPE_UNITS = ['gram', 'kg', 'ml', 'liter', 'pcs'];

interface RecipeDraftRow {
  ingredient_id: string;
  quantity_per_portion: string;
  unit: string;
  is_removable: boolean;
}

function createEmptyRecipeRow(): RecipeDraftRow {
  return {
    ingredient_id: '',
    quantity_per_portion: '',
    unit: '',
    is_removable: true,
  };
}

function resolveDefaultUnit(ingredient: Ingredient | undefined): string {
  if (!ingredient) return '';
  if (ingredient.unit === 'kg') return 'gram';
  if (ingredient.unit === 'liter') return 'ml';
  return ingredient.unit;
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
  const [newRecipeRows, setNewRecipeRows] = useState<RecipeDraftRow[]>([]);

  // Menu search
  const [searchQuery, setSearchQuery] = useState('');

  // Edit Menu Modal
  const [editingMenu, setEditingMenu] = useState<MenuItem | null>(null);
  const [editName, setEditName] = useState('');
  const [editStationId, setEditStationId] = useState('');
  const [editDuration, setEditDuration] = useState(10);
  const [editBuffer, setEditBuffer] = useState(2);
  const [editActive, setEditActive] = useState(true);
  const [savingEditMenu, setSavingEditMenu] = useState(false);

  // Delete Menu Confirm Dialog
  const [deletingMenu, setDeletingMenu] = useState<MenuItem | null>(null);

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

  function openEditMenuModal(menu: MenuItem) {
    setEditingMenu(menu);
    setEditName(menu.name);
    setEditStationId(menu.station_id);
    setEditDuration(menu.standard_duration_minutes);
    setEditBuffer(menu.prep_buffer_minutes);
    setEditActive(menu.active);
  }

  async function handleSaveEditMenuModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingMenu || !editName.trim() || !editStationId) return;

    setSavingEditMenu(true);
    try {
      await api.updateMenu(editingMenu.id, {
        name: editName.trim(),
        station_id: editStationId,
        standard_duration_minutes: Math.max(1, editDuration),
        prep_buffer_minutes: Math.max(0, editBuffer),
        active: editActive,
      });
      await load();
      notify(`Menu "${editName.trim()}" berhasil diperbarui.`);
      setEditingMenu(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui menu');
    } finally {
      setSavingEditMenu(false);
    }
  }

  async function handleConfirmDeleteMenu() {
    if (!deletingMenu) return;
    const target = deletingMenu;
    try {
      await api.deleteMenu(target.id);
      await load();
      notify(`Menu "${target.name}" berhasil dihapus. Riwayat masak tetap tersimpan.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menghapus menu');
    } finally {
      setDeletingMenu(null);
    }
  }

  function addNewRecipeRow() {
    setNewRecipeRows((prev) => [...prev, createEmptyRecipeRow()]);
  }

  function handleSelectNewIngredient(idx: number, ingredientId: string) {
    const selected = ingredients.find((ing) => ing.id === ingredientId);
    const autoUnit = resolveDefaultUnit(selected);
    setNewRecipeRows((prev) =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              ingredient_id: ingredientId,
              unit: ingredientId ? r.unit || autoUnit : '',
              quantity_per_portion: ingredientId ? r.quantity_per_portion : '',
            }
          : r
      )
    );
  }

  const filteredMenus = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return menus;
    const score = (m: MenuItem) => {
      const name = m.name.toLowerCase();
      if (name === q) return 100;
      if (name.startsWith(q)) return 90;
      if (name.split(/\s+/).some((w) => w.startsWith(q))) return 80;
      if (name.includes(q)) return 70;
      if (m.code.toLowerCase().includes(q) || m.station_code.toLowerCase().includes(q)) return 50;
      if (m.ingredients.some((i) => i.ingredient_name.toLowerCase().includes(q))) return 30;
      return 0;
    };
    return menus
      .map((m) => ({ m, s: score(m) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.m);
  }, [menus, searchQuery]);

  async function handleCreateMenu(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newStationId) return;

    // Validasi baris bahan jika pengguna menambahkan baris bahan
    for (let i = 0; i < newRecipeRows.length; i += 1) {
      const row = newRecipeRows[i];
      if (!row.ingredient_id) {
        notify(`Baris bahan ke-${i + 1} belum memilih bahan makanan.`);
        return;
      }
      const qty = Number(row.quantity_per_portion);
      if (!row.quantity_per_portion || Number.isNaN(qty) || qty <= 0) {
        notify(`Kuantitas bahan pada baris ke-${i + 1} harus diisi lebih dari 0.`);
        return;
      }
      if (!row.unit) {
        notify(`Satuan bahan pada baris ke-${i + 1} belum dipilih.`);
        return;
      }
    }

    const seen = new Set<string>();
    const cleanIngredients = newRecipeRows
      .filter((r) => {
        if (seen.has(r.ingredient_id)) return false;
        seen.add(r.ingredient_id);
        return true;
      })
      .map((r) => ({
        ingredient_id: r.ingredient_id,
        quantity_per_portion: Number(r.quantity_per_portion),
        unit: r.unit,
        is_removable: r.is_removable,
      }));

    try {
      const res = await api.createMenu({
        name: newName.trim(),
        station_id: newStationId,
        standard_duration_minutes: newDuration,
        prep_buffer_minutes: newBuffer,
        ingredients: cleanIngredients,
      });
      setNewName('');
      setNewRecipeRows([]);
      await load();
      notify(
        `Menu "${res.menu.name}" ditambahkan beserta ${cleanIngredients.length} bahan resep.`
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
        quantity_per_portion: String(mi.quantity_per_portion),
        unit: mi.unit,
        is_removable: mi.is_removable,
      }))
    );
  }

  function addRecipeRow() {
    setRecipeRows((prev) => [...prev, createEmptyRecipeRow()]);
  }

  function handleSelectModalIngredient(idx: number, ingredientId: string) {
    const selected = ingredients.find((ing) => ing.id === ingredientId);
    const autoUnit = resolveDefaultUnit(selected);
    setRecipeRows((prev) =>
      prev.map((r, i) =>
        i === idx
          ? {
              ...r,
              ingredient_id: ingredientId,
              unit: ingredientId ? r.unit || autoUnit : '',
              quantity_per_portion: ingredientId ? r.quantity_per_portion : '',
            }
          : r
      )
    );
  }

  async function saveRecipe() {
    if (!editingRecipeMenu) return;

    for (let i = 0; i < recipeRows.length; i += 1) {
      const row = recipeRows[i];
      if (!row.ingredient_id) {
        notify(`Baris bahan ke-${i + 1} belum memilih bahan makanan.`);
        return;
      }
      const qty = Number(row.quantity_per_portion);
      if (!row.quantity_per_portion || Number.isNaN(qty) || qty <= 0) {
        notify(`Kuantitas bahan pada baris ke-${i + 1} harus diisi lebih dari 0.`);
        return;
      }
      if (!row.unit) {
        notify(`Satuan bahan pada baris ke-${i + 1} belum dipilih.`);
        return;
      }
    }

    // Deduplicate by ingredient_id
    const seen = new Set<string>();
    const cleanRows = recipeRows
      .filter((r) => {
        if (seen.has(r.ingredient_id)) return false;
        seen.add(r.ingredient_id);
        return true;
      })
      .map((r) => ({
        ingredient_id: r.ingredient_id,
        quantity_per_portion: Number(r.quantity_per_portion),
        unit: r.unit,
        is_removable: r.is_removable,
      }));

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
        <h1 className="text-3xl font-black text-brand-ink flex items-center gap-2">
          <UtensilsCrossed className="h-6 w-6 text-brand-dark" />
          Menu, Daftar Bahan & Satuan Pengukuran
        </h1>
        <p className="text-base text-brand-muted">
          Setiap menu terhubung langsung dengan daftar bahan baku & satuannya. Saat pesanan
          selesai, stok bahan otomatis berkurang (dan bahan yang dicentang “Tanpa ...”
          otomatis dilewati).
        </p>
      </div>

      {message && (
        <div className="rounded-xl bg-brand-ink px-4 py-2.5 text-base font-bold text-brand">
          {message}
        </div>
      )}

      {/* Add Menu Card */}
      <form
        onSubmit={handleCreateMenu}
        className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm"
      >
        <h2 className="text-base font-extrabold uppercase tracking-wide text-brand-muted mb-3">
          Tambah Menu Baru
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end">
          <div className="sm:col-span-4">
            <label className="block text-sm font-bold text-brand-muted mb-1">Nama Menu</label>
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: Ribeye Steak"
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-semibold"
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-sm font-bold text-brand-muted mb-1">Stasiun Dapur</label>
            <select
              value={newStationId}
              onChange={(e) => setNewStationId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-brand-border bg-white px-3 text-base font-semibold"
            >
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  [{s.code}] {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-sm font-bold text-brand-muted mb-1">Durasi (mnt)</label>
            <input
              type="number"
              min={1}
              max={120}
              value={newDuration}
              onChange={(e) => setNewDuration(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-bold"
            />
          </div>
          <div className="sm:col-span-1">
            <label className="block text-sm font-bold text-brand-muted mb-1">Buffer</label>
            <input
              type="number"
              min={0}
              max={30}
              value={newBuffer}
              onChange={(e) => setNewBuffer(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-bold"
            />
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl bg-brand px-4 text-base font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white"
            >
              <Plus className="h-4 w-4" />
              Simpan Menu
            </button>
          </div>
        </div>

        {/* Daftar bahan langsung diinput saat menambah menu */}
        <div className="mt-4 space-y-2.5 border-t border-brand-border pt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold uppercase tracking-wide text-brand-muted">
              Daftar Bahan per Porsi ({newRecipeRows.length} bahan)
            </h3>
            <button
              type="button"
              onClick={addNewRecipeRow}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-brand/30 px-3 text-sm font-extrabold text-brand-ink hover:bg-brand"
            >
              <Plus className="h-3.5 w-3.5" /> Tambah Bahan
            </button>
          </div>

          {newRecipeRows.length === 0 ? (
            <p className="rounded-xl border border-dashed border-brand-border p-3 text-sm text-brand-muted">
              Belum ada bahan. Klik “Tambah Bahan” untuk mengisi bahan makanan &
              kuantitas resep menu baru ini.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2 px-2.5 text-xs font-bold text-brand-muted">
                <span className="col-span-6">Bahan Makanan</span>
                <span className="col-span-3 text-center">Kuantitas</span>
                <span className="col-span-2">Satuan</span>
                <span className="col-span-1 text-center">Aksi</span>
              </div>
              {newRecipeRows.map((row, idx) => {
                const isIngredientChosen = Boolean(row.ingredient_id);
                return (
                  <div
                    key={idx}
                    className="grid grid-cols-12 gap-2 items-center rounded-xl border border-brand-border bg-brand-bg/60 p-2.5"
                  >
                    <select
                      value={row.ingredient_id}
                      onChange={(e) => handleSelectNewIngredient(idx, e.target.value)}
                      className="col-span-6 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-sm font-bold"
                    >
                      <option value="">-- Pilih bahan makanan --</option>
                      {ingredients.map((ing) => (
                        <option key={ing.id} value={ing.id}>
                          {ing.name} (stok: {ing.current_stock} {ing.unit})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      disabled={!isIngredientChosen}
                      value={row.quantity_per_portion}
                      placeholder={isIngredientChosen ? 'Jumlah' : '-'}
                      onChange={(e) =>
                        setNewRecipeRows((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, quantity_per_portion: e.target.value } : r
                          )
                        )
                      }
                      className="col-span-3 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-center text-sm font-black disabled:bg-slate-100 disabled:text-slate-400"
                    />
                    <select
                      disabled={!isIngredientChosen}
                      value={row.unit}
                      onChange={(e) =>
                        setNewRecipeRows((prev) =>
                          prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r))
                        )
                      }
                      className="col-span-2 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-sm font-bold disabled:bg-slate-100 disabled:text-slate-400"
                    >
                      <option value="">Satuan</option>
                      {RECIPE_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => setNewRecipeRows((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 flex h-9 items-center justify-center rounded-lg text-red-600 hover:bg-red-50"
                      title="Hapus baris bahan"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </form>

      {/* Pencarian Menu */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari menu (nama, kode, stasiun, atau bahan)..."
          className="w-full min-h-[46px] rounded-xl border border-brand-border bg-brand/15 pl-10 pr-9 text-base font-semibold text-brand-ink focus:border-brand-dark focus:outline-none"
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
      {searchQuery && filteredMenus.length === 0 && (
        <p className="text-center text-base font-semibold text-brand-muted">
          Menu “{searchQuery}” tidak ditemukan.
        </p>
      )}

      {/* Menu Cards with Synced Ingredients & Units */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {filteredMenus.map((m) => (
          <article
            key={m.id}
            className="rounded-2xl border border-brand-border bg-brand/15 p-5 shadow-sm space-y-4"
          >
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-xl font-black text-brand-ink">{m.name}</h3>
                  <span className="rounded-lg bg-brand-ink px-2 py-0.5 text-xs font-extrabold text-brand">
                    {m.station_code}
                  </span>
                  {!m.active && (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-600">
                      Nonaktif
                    </span>
                  )}
                </div>
                <p className="text-sm text-brand-muted mt-0.5">Kode: {m.code}</p>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {m.estimated_portions_available !== null && (
                  <span
                    className={`rounded-full px-3 py-1 text-sm font-extrabold ${
                      m.has_low_stock_ingredient
                        ? 'bg-amber-100 text-amber-900 border border-amber-300'
                        : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    Stok ~{m.estimated_portions_available} porsi
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => openEditMenuModal(m)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-brand-border bg-white px-2.5 py-1 text-sm font-extrabold text-brand-ink hover:bg-brand-bg"
                  title="Edit detail menu"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => setDeletingMenu(m)}
                  className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-sm font-extrabold text-red-700 hover:bg-red-100"
                  title="Hapus menu"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Hapus
                </button>
              </div>
            </div>

            {/* Duration & Station Controls */}
            <div className="grid grid-cols-12 gap-2 items-end rounded-xl bg-brand-bg/70 p-3 border border-brand-border">
              <div className="col-span-5">
                <label className="block text-xs font-bold text-brand-muted mb-1">Stasiun</label>
                <select
                  value={m.station_id}
                  onChange={(e) =>
                    setMenus((prev) =>
                      prev.map((x) => (x.id === m.id ? { ...x, station_id: e.target.value } : x))
                    )
                  }
                  className="w-full min-h-[38px] rounded-lg border border-brand-border bg-white px-2 text-sm font-bold"
                >
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} — {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-bold text-brand-muted mb-1">Masak</label>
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
                  className="w-full min-h-[38px] rounded-lg border border-brand-border bg-white px-2 text-sm font-bold text-center"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-bold text-brand-muted mb-1">Buffer</label>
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
                  className="w-full min-h-[38px] rounded-lg border border-brand-border bg-white px-2 text-sm font-bold text-center"
                />
              </div>
              <div className="col-span-3">
                <button
                  type="button"
                  disabled={savingId === m.id}
                  onClick={() => handleSaveMenu(m)}
                  className="flex min-h-[38px] w-full items-center justify-center gap-1 rounded-lg bg-brand-ink px-2 text-sm font-extrabold text-brand hover:opacity-90 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  Simpan
                </button>
              </div>
            </div>

            {/* Daftar Bahan & Satuan Pengukuran */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold uppercase tracking-wide text-brand-muted">
                  Daftar Bahan per Porsi ({m.ingredients.length} bahan)
                </h4>
                <button
                  type="button"
                  onClick={() => openRecipeEditor(m)}
                  className="inline-flex items-center gap-1 rounded-lg bg-brand/70 px-2.5 py-1 text-sm font-extrabold text-brand-ink hover:bg-brand"
                >
                  <ChefHat className="h-3.5 w-3.5" />
                  Atur Bahan & Satuan
                </button>
              </div>

              {m.ingredients.length === 0 ? (
                <p className="rounded-xl border border-dashed border-brand-border p-3 text-sm text-brand-muted">
                  Belum ada bahan terdaftar. Klik “Atur Bahan & Satuan” untuk
                  menambahkan.
                </p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {m.ingredients.map((mi) => {
                    const isExpRed = mi.expiry_level === 'RED';
                    const isExpYellow = mi.expiry_level === 'YELLOW';
                    return (
                      <span
                        key={mi.id}
                        className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-sm font-bold ${
                          isExpRed
                            ? 'border-red-400 bg-red-50 text-red-950'
                            : isExpYellow || mi.is_low_stock
                              ? 'border-amber-300 bg-amber-50 text-amber-950'
                              : 'border-brand-border bg-brand-bg text-brand-ink'
                        }`}
                      >
                        {(mi.is_low_stock || isExpRed || isExpYellow) && (
                          <AlertTriangle
                            className={`h-3 w-3 ${isExpRed ? 'text-red-600' : 'text-amber-600'}`}
                          />
                        )}
                        <span>{mi.ingredient_name}</span>
                        <span className="font-black text-brand-dark">
                          {mi.quantity_per_portion} {mi.unit}
                        </span>
                        {(isExpRed || isExpYellow) &&
                          mi.days_to_expiry !== null &&
                          mi.days_to_expiry !== undefined && (
                            <span
                              className={`ml-1 rounded px-1.5 py-0.5 text-[11px] font-black ${
                                isExpRed
                                  ? 'bg-red-600 text-white'
                                  : 'bg-amber-400 text-amber-950'
                              }`}
                            >
                              {mi.days_to_expiry <= 0 ? 'Exp hari ini' : `Exp ${mi.days_to_expiry}h`}
                            </span>
                          )}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          </article>
        ))}
      </div>

      {/* Modal Edit Menu */}
      {editingMenu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleSaveEditMenuModal}
            className="w-full max-w-lg rounded-2xl border border-brand-border bg-white p-6 shadow-2xl space-y-4"
          >
            <div>
              <h3 className="text-xl font-black text-brand-ink">Edit Menu — {editingMenu.name}</h3>
              <p className="text-sm text-brand-muted mt-0.5">
                Kode menu: <code>{editingMenu.code}</code>
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-sm font-bold text-brand-muted mb-1">Nama Menu</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-semibold"
                />
              </div>

              <div>
                <label className="block text-sm font-bold text-brand-muted mb-1">
                  Stasiun Dapur
                </label>
                <select
                  value={editStationId}
                  onChange={(e) => setEditStationId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-brand-border bg-white px-3 text-base font-semibold"
                >
                  {stations.map((s) => (
                    <option key={s.id} value={s.id}>
                      [{s.code}] {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-bold text-brand-muted mb-1">
                    Durasi Masak (menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    required
                    value={editDuration}
                    onChange={(e) => setEditDuration(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-bold"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-brand-muted mb-1">
                    Buffer Persiapan (menit)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    required
                    value={editBuffer}
                    onChange={(e) => setEditBuffer(Number(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-bold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-brand-border bg-brand-bg/60 p-3 text-sm font-bold text-brand-ink cursor-pointer">
                <input
                  type="checkbox"
                  checked={editActive}
                  onChange={(e) => setEditActive(e.target.checked)}
                  className="h-4 w-4 rounded border-brand-border"
                />
                Menu aktif (tersedia untuk pemesanan baru)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMenu(null)}
                className="min-h-[44px] rounded-xl border border-brand-border px-4 text-base font-bold text-brand-muted"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEditMenu}
                className="min-h-[44px] rounded-xl bg-brand-ink px-5 text-base font-extrabold text-brand hover:opacity-90 disabled:opacity-50"
              >
                {savingEditMenu ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Pop-up Konfirmasi Hapus Menu */}
      <ConfirmDialog
        open={Boolean(deletingMenu)}
        title="Hapus Menu?"
        message={
          deletingMenu
            ? `Menu "${deletingMenu.name}" akan dihapus dari daftar menu aktif dan pemesanan baru. Seluruh riwayat masak sebelumnya untuk menu ini akan tetap tersimpan.`
            : ''
        }
        confirmLabel="Ya, Hapus Menu"
        danger
        onClose={() => setDeletingMenu(null)}
        onConfirm={handleConfirmDeleteMenu}
      />

      {/* Modal Editor Resep Bahan & Satuan Pengukuran */}
      {editingRecipeMenu && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-brand-border bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-black text-brand-ink">
                  Atur Bahan & Satuan — {editingRecipeMenu.name}
                </h3>
                <p className="text-sm text-brand-muted mt-0.5">
                  Tentukan daftar bahan resep per porsi beserta satuan pengukurannya (
                  <code>gram</code>, <code>kg</code>, <code>ml</code>, <code>liter</code>,{' '}
                  <code>pcs</code>).
                </p>
              </div>
              <button
                type="button"
                onClick={addRecipeRow}
                className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-xl bg-brand px-3 text-sm font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white"
              >
                <Plus className="h-4 w-4" /> Tambah Bahan
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {recipeRows.length === 0 ? (
                <p className="rounded-xl border border-dashed border-brand-border p-4 text-center text-sm text-brand-muted">
                  Belum ada bahan. Klik “Tambah Bahan”.
                </p>
              ) : (
                <>
                  <div className="grid grid-cols-12 gap-2 px-2.5 text-xs font-bold text-brand-muted">
                    <span className="col-span-6">Bahan Makanan</span>
                    <span className="col-span-3 text-center">Kuantitas</span>
                    <span className="col-span-2">Satuan</span>
                    <span className="col-span-1 text-center">Aksi</span>
                  </div>
                  {recipeRows.map((row, idx) => {
                    const isIngredientChosen = Boolean(row.ingredient_id);
                    return (
                      <div
                        key={idx}
                        className="grid grid-cols-12 gap-2 items-center rounded-xl border border-brand-border bg-brand-bg/60 p-2.5"
                      >
                        <select
                          value={row.ingredient_id}
                          onChange={(e) => handleSelectModalIngredient(idx, e.target.value)}
                          className="col-span-6 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-sm font-bold"
                        >
                          <option value="">-- Pilih bahan makanan --</option>
                          {ingredients.map((ing) => (
                            <option key={ing.id} value={ing.id}>
                              {ing.name} (stok: {ing.current_stock} {ing.unit})
                            </option>
                          ))}
                        </select>

                        <input
                          type="number"
                          step="any"
                          min="0.01"
                          disabled={!isIngredientChosen}
                          value={row.quantity_per_portion}
                          placeholder={isIngredientChosen ? 'Jumlah' : '-'}
                          onChange={(e) =>
                            setRecipeRows((prev) =>
                              prev.map((r, i) =>
                                i === idx ? { ...r, quantity_per_portion: e.target.value } : r
                              )
                            )
                          }
                          className="col-span-3 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-center text-sm font-black disabled:bg-slate-100 disabled:text-slate-400"
                        />

                        <select
                          disabled={!isIngredientChosen}
                          value={row.unit}
                          onChange={(e) =>
                            setRecipeRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r))
                            )
                          }
                          className="col-span-2 min-h-[40px] rounded-lg border border-brand-border bg-white px-2 text-sm font-bold disabled:bg-slate-100 disabled:text-slate-400"
                        >
                          <option value="">Satuan</option>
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
                    );
                  })}
                </>
              )}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRecipeMenu(null)}
                className="min-h-[44px] rounded-xl border border-brand-border px-4 text-base font-bold text-brand-muted"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingRecipe}
                onClick={saveRecipe}
                className="min-h-[44px] rounded-xl bg-brand-ink px-5 text-base font-extrabold text-brand hover:opacity-90 disabled:opacity-50"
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
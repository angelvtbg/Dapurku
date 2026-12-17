'use client';

import {
  BellRing,
  CheckCheck,
  History,
  Minus,
  PackageCheck,
  Plus,
  Search,
  Send,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ExpiryAlertBanner,
  formatExpiryCountdown,
} from '@/components/kitchen/ExpiryAlertBanner';
import { api } from '@/lib/api';
import { formatClock, formatDateShort, formatRupiah, PO_STATUS_LABELS } from '@/lib/format';
import {
  Ingredient,
  POStatus,
  PurchaseOrderDraft,
  PurchasingNotification,
  StockMovement,
  StockMovementType,
  Supplier,
} from '@/types';

const INGREDIENT_UNITS = ['kg', 'gram', 'liter', 'ml', 'pcs'];

const MOVEMENT_LABELS: Record<StockMovementType, { label: string; badge: string }> = {
  ORDER_COMPLETED: { label: 'Pesanan Selesai', badge: 'bg-brand/30 text-brand-ink' },
  FOOD_WASTE: { label: 'Food Waste', badge: 'bg-red-100 text-red-700' },
  PO_RECEIVED: { label: 'PO Diterima', badge: 'bg-emerald-100 text-emerald-800' },
  MANUAL_ADJUST: { label: 'Ubah Manual', badge: 'bg-slate-200 text-slate-700' },
};

const NEXT_PO_STEPS: Partial<Record<POStatus, { status: POStatus; label: string }>> = {
  DRAFT: { status: 'REVIEWED', label: 'Tandai Ditinjau' },
  REVIEWED: { status: 'APPROVED', label: 'Setujui PO' },
  APPROVED: { status: 'ORDERED', label: 'Tandai Sudah Dipesan' },
  ORDERED: { status: 'RECEIVED', label: 'Terima Barang (+Stok)' },
};

export default function ReplenishmentPage() {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrderDraft[]>([]);
  const [notifications, setNotifications] = useState<PurchasingNotification[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Stock Search & Filter State
  const [stockSearch, setStockSearch] = useState('');
  const [stockStatusFilter, setStockStatusFilter] = useState<'ALL' | 'LOW' | 'SAFE' | 'EXPIRING'>(
    'ALL'
  );

  // Add Ingredient Form State
  const [showAddIngredient, setShowAddIngredient] = useState(false);
  const [ingName, setIngName] = useState('');
  const [ingUnit, setIngUnit] = useState('kg');
  const [ingUnitCost, setIngUnitCost] = useState('');
  const [ingCurrentStock, setIngCurrentStock] = useState('');
  const [ingReorderPoint, setIngReorderPoint] = useState('');
  const [ingDefaultReorderQty, setIngDefaultReorderQty] = useState('10');
  const [ingExpiryDate, setIngExpiryDate] = useState('');
  const [ingSupplierId, setIngSupplierId] = useState('');
  const [creatingIngredient, setCreatingIngredient] = useState(false);

  const load = useCallback(async () => {
    await api.ensureLocalDemoSession();
    const [ingRes, poRes, notifRes, movRes, supRes] = await Promise.all([
      api.getIngredients(),
      api.getPurchaseOrders(),
      api.getPurchasingNotifications(25),
      api.getStockMovements(25),
      api.getSuppliers(),
    ]);
    setIngredients(ingRes.ingredients);
    setPurchaseOrders(poRes.purchase_orders);
    setNotifications(notifRes.notifications);
    setMovements(movRes.movements);
    setSuppliers(supRes.suppliers);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 4500);
  }

  function resetAddIngredientForm() {
    setIngName('');
    setIngUnit('kg');
    setIngUnitCost('');
    setIngCurrentStock('');
    setIngReorderPoint('');
    setIngDefaultReorderQty('10');
    setIngExpiryDate('');
    setIngSupplierId('');
  }

  async function handleCreateIngredient(e: React.FormEvent) {
    e.preventDefault();
    if (!ingName.trim()) return;

    const unitCost = Number(ingUnitCost);
    const currentStock = Number(ingCurrentStock);
    const reorderPoint = Number(ingReorderPoint);
    const defaultReorderQty = Number(ingDefaultReorderQty);

    if (Number.isNaN(unitCost) || unitCost < 0) {
      notify('Harga satuan tidak valid.');
      return;
    }
    if (Number.isNaN(currentStock) || currentStock < 0) {
      notify('Stok awal tidak valid.');
      return;
    }
    if (Number.isNaN(reorderPoint) || reorderPoint < 0) {
      notify('Batas Reorder Point (ROP) tidak valid.');
      return;
    }
    if (Number.isNaN(defaultReorderQty) || defaultReorderQty <= 0) {
      notify('Kuantitas restok default harus lebih dari 0.');
      return;
    }

    setCreatingIngredient(true);
    try {
      const res = await api.createIngredient({
        name: ingName.trim(),
        unit: ingUnit,
        unit_cost: unitCost,
        current_stock: currentStock,
        reorder_point: reorderPoint,
        default_reorder_qty: defaultReorderQty,
        nearest_expiry_date: ingExpiryDate || null,
        default_supplier_id: ingSupplierId || null,
      });
      resetAddIngredientForm();
      setShowAddIngredient(false);
      await load();
      if (res.auto_po?.created) {
        notify(
          `Bahan "${res.ingredient.name}" ditambahkan. Karena stok <= ROP, draf ${res.auto_po.draft.po_number} otomatis dibuat!`
        );
      } else {
        notify(`Bahan makanan "${res.ingredient.name}" berhasil ditambahkan ke daftar stok.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menambah bahan makanan');
    } finally {
      setCreatingIngredient(false);
    }
  }

  async function adjustStock(ing: Ingredient, delta: number) {
    setBusyId(ing.id);
    try {
      const res = await api.updateIngredientStock(ing.id, { delta });
      await load();
      if (res.auto_po?.created) {
        notify(
          `Stok ${ing.name} menyentuh batas reorder point! Draf ${res.auto_po.draft.po_number} otomatis dibuat & notifikasi dikirim ke Staf Purchasing.`
        );
      } else {
        notify(`Stok ${ing.name} diperbarui menjadi ${res.ingredient.current_stock} ${ing.unit}.`);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui stok');
    } finally {
      setBusyId(null);
    }
  }

  async function advancePO(po: PurchaseOrderDraft, nextStatus: POStatus) {
    setBusyId(po.id);
    try {
      await api.updatePurchaseOrderStatus(po.id, nextStatus);
      await load();
      notify(
        nextStatus === 'RECEIVED'
          ? `${po.po_number} diterima gudang — stok bahan baku otomatis bertambah!`
          : `Status ${po.po_number} diperbarui menjadi ${PO_STATUS_LABELS[nextStatus]}.`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memperbarui PO');
    } finally {
      setBusyId(null);
    }
  }

  async function resendAlert(po: PurchaseOrderDraft) {
    setBusyId(po.id);
    try {
      await api.resendPurchasingAlert(po.id);
      await load();
      notify(`Pengingat draf ${po.po_number} dikirim ulang khusus ke Staf Purchasing.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengirim notifikasi');
    } finally {
      setBusyId(null);
    }
  }

  const filteredIngredients = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    const filtered = ingredients.filter((ing) => {
      if (stockStatusFilter === 'LOW' && !ing.is_low_stock) return false;
      if (stockStatusFilter === 'SAFE' && ing.is_low_stock) return false;
      if (
        stockStatusFilter === 'EXPIRING' &&
        !(
          ing.current_stock > 0 &&
          ing.days_to_expiry !== null &&
          ing.days_to_expiry >= 0 &&
          ing.days_to_expiry <= 7
        )
      ) {
        return false;
      }
      if (!q) return true;

      const matchName = ing.name.toLowerCase().includes(q);
      const matchUnit = ing.unit.toLowerCase().includes(q);
      const matchSupplier = (ing.supplier_name || '').toLowerCase().includes(q);
      const matchMenu = (ing.used_in_menus || []).some((u) =>
        u.menu_name.toLowerCase().includes(q)
      );
      return matchName || matchUnit || matchSupplier || matchMenu;
    });

    if (stockStatusFilter === 'EXPIRING') {
      return [...filtered].sort(
        (a, b) => (a.days_to_expiry ?? 999) - (b.days_to_expiry ?? 999)
      );
    }
    return filtered;
  }, [ingredients, stockSearch, stockStatusFilter]);

  const lowStockCount = ingredients.filter((i) => i.is_low_stock).length;
  const expiringCount = ingredients.filter(
    (i) =>
      i.current_stock > 0 &&
      i.days_to_expiry !== null &&
      i.days_to_expiry >= 0 &&
      i.days_to_expiry <= 7
  ).length;
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-block rounded-full bg-teal-100 px-3 py-0.5 text-sm font-extrabold text-teal-900">
            Stakeholder: Purchasing & Kepala Gudang
          </span>
          <h1 className="mt-1 text-3xl font-black text-brand-ink flex items-center gap-2">
            <PackageCheck className="h-6 w-6 text-brand-dark" />
            Smart Auto-Replenishment & Purchasing Alert
          </h1>
          <p className="text-base text-brand-muted">
            Saat stok menyentuh <em>reorder point</em>, sistem otomatis membuat draf Purchase Order
            (PO) dan mengirim notifikasi <strong>khusus ke staf purchasing internal</strong> (tanpa
            mengirim langsung ke pihak supplier).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2 text-sm font-bold text-teal-950 flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-teal-700 shrink-0" />
            <span>Kebijakan Alert: Hanya Internal Staf Purchasing</span>
          </div>
          <button
            type="button"
            onClick={() => setShowAddIngredient((prev) => !prev)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white"
          >
            {showAddIngredient ? (
              <>
                <X className="h-4 w-4" /> Tutup Form
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" /> Tambah Bahan Makanan
              </>
            )}
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-brand-ink px-4 py-2.5 text-base font-bold text-brand">
          {toast}
        </div>
      )}

      {/* Form Tambah Bahan Makanan Baru */}
      {showAddIngredient && (
        <form
          onSubmit={handleCreateIngredient}
          className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold uppercase tracking-wide text-brand-muted">
              Tambah Bahan Makanan Baru
            </h2>
            <button
              type="button"
              onClick={() => setShowAddIngredient(false)}
              className="text-brand-muted hover:text-brand-ink"
              aria-label="Tutup form"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-4">
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Nama Bahan Makanan *
              </label>
              <input
                type="text"
                required
                value={ingName}
                onChange={(e) => setIngName(e.target.value)}
                placeholder="Contoh: Daging Sapi Tenderloin"
                className="w-full min-h-[42px] rounded-xl border border-brand-border px-3 text-base font-semibold"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-bold text-brand-muted mb-1">Satuan Stok *</label>
              <select
                value={ingUnit}
                onChange={(e) => setIngUnit(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-brand-border bg-white px-3 text-base font-semibold"
              >
                {INGREDIENT_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Harga Satuan (Rp/{ingUnit}) *
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={ingUnitCost}
                onChange={(e) => setIngUnitCost(e.target.value)}
                placeholder="Contoh: 120000"
                className="w-full min-h-[42px] rounded-xl border border-brand-border px-3 text-base font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Supplier Referensi
              </label>
              <select
                value={ingSupplierId}
                onChange={(e) => setIngSupplierId(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-brand-border bg-white px-3 text-base font-semibold"
              >
                <option value="">-- Tanpa supplier --</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Stok Awal ({ingUnit}) *
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={ingCurrentStock}
                onChange={(e) => setIngCurrentStock(e.target.value)}
                placeholder="Contoh: 15"
                className="w-full min-h-[42px] rounded-xl border border-brand-border px-3 text-base font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Batas Minimum / ROP ({ingUnit}) *
              </label>
              <input
                type="number"
                min={0}
                step="any"
                required
                value={ingReorderPoint}
                onChange={(e) => setIngReorderPoint(e.target.value)}
                placeholder="Contoh: 5"
                className="w-full min-h-[42px] rounded-xl border border-brand-border px-3 text-base font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Qty Restok Default ({ingUnit}) *
              </label>
              <input
                type="number"
                min={0.1}
                step="any"
                required
                value={ingDefaultReorderQty}
                onChange={(e) => setIngDefaultReorderQty(e.target.value)}
                placeholder="Contoh: 10"
                className="w-full min-h-[42px] rounded-xl border border-brand-border px-3 text-base font-bold"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Kedaluwarsa Terdekat
              </label>
              <input
                type="date"
                value={ingExpiryDate}
                onChange={(e) => setIngExpiryDate(e.target.value)}
                className="w-full min-h-[42px] rounded-xl border border-brand-border px-3 text-base font-semibold"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                resetAddIngredientForm();
                setShowAddIngredient(false);
              }}
              className="min-h-[42px] rounded-xl border border-brand-border px-4 text-sm font-bold text-brand-muted"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={creatingIngredient}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-brand-ink px-5 text-sm font-extrabold text-brand hover:opacity-90 disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              {creatingIngredient ? 'Menyimpan...' : 'Simpan Bahan Makanan'}
            </button>
          </div>
        </form>
      )}

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-amber-300 bg-white p-4 shadow-sm">
          <p className="text-sm font-extrabold uppercase text-amber-800">Bahan di Bawah ROP</p>
          <p className="mt-1 text-4xl font-black text-amber-700">{lowStockCount} Bahan</p>
        </div>
        <div className="rounded-2xl border border-brand-border bg-white p-4 shadow-sm">
          <p className="text-sm font-extrabold uppercase text-brand-muted">Total Draf PO Aktif</p>
          <p className="mt-1 text-4xl font-black text-brand-ink">
            {purchaseOrders.filter((p) => !['RECEIVED', 'CANCELLED'].includes(p.status)).length} PO
          </p>
        </div>
        <div className="rounded-2xl border border-brand-border bg-white p-4 shadow-sm">
          <p className="text-sm font-extrabold uppercase text-brand-muted">
            Notifikasi Purchasing Belum Dibaca
          </p>
          <p className="mt-1 text-4xl font-black text-red-600">{unreadCount}</p>
        </div>
      </div>

      {/* 2-Tier Expiry Alert Panel (Red <= 3d, Yellow 4-7d, Sorted Closest First) */}
      <ExpiryAlertBanner ingredients={ingredients} actionHref="/waste" actionLabel="Laporan Waste" />

      {/* Main Split: Stock Table + PO Drafts */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Ingredient Stock Monitoring */}
        <section className="xl:col-span-7 rounded-2xl border border-brand-border bg-white shadow-sm overflow-hidden">
          <div className="border-b border-brand-border px-5 py-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-brand-ink">
                Stok Bahan Baku & Reorder Point (ROP)
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-brand-muted hidden sm:inline">
                  Kurangi stok ≤ ROP untuk uji auto-PO
                </span>
                {!showAddIngredient && (
                  <button
                    type="button"
                    onClick={() => setShowAddIngredient(true)}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-brand/30 px-2.5 text-sm font-extrabold text-brand-ink hover:bg-brand"
                  >
                    <Plus className="h-3.5 w-3.5" /> Bahan Baru
                  </button>
                )}
              </div>
            </div>

            {/* Bilah Pencarian & Filter Status Stok */}
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
                <input
                  type="text"
                  value={stockSearch}
                  onChange={(e) => setStockSearch(e.target.value)}
                  placeholder="Cari nama bahan, supplier, atau menu..."
                  className="w-full min-h-[40px] rounded-xl border border-brand-border bg-brand-bg/50 pl-9 pr-8 text-sm font-semibold text-brand-ink focus:border-brand-dark focus:bg-white focus:outline-none"
                />
                {stockSearch && (
                  <button
                    type="button"
                    onClick={() => setStockSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-brand-muted hover:text-brand-ink"
                    aria-label="Hapus pencarian bahan"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="inline-flex rounded-xl border border-brand-border bg-brand-bg/50 p-1 text-sm font-extrabold">
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('ALL')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    stockStatusFilter === 'ALL'
                      ? 'bg-brand-ink text-brand'
                      : 'text-brand-muted hover:text-brand-ink'
                  }`}
                >
                  Semua ({ingredients.length})
                </button>
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('LOW')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    stockStatusFilter === 'LOW'
                      ? 'bg-red-600 text-white'
                      : 'text-brand-muted hover:text-brand-ink'
                  }`}
                >
                  Kritis ({lowStockCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('SAFE')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    stockStatusFilter === 'SAFE'
                      ? 'bg-emerald-700 text-white'
                      : 'text-brand-muted hover:text-brand-ink'
                  }`}
                >
                  Aman ({ingredients.length - lowStockCount})
                </button>
                <button
                  type="button"
                  onClick={() => setStockStatusFilter('EXPIRING')}
                  className={`rounded-lg px-2.5 py-1 transition ${
                    stockStatusFilter === 'EXPIRING'
                      ? 'bg-amber-500 text-amber-950'
                      : 'text-brand-muted hover:text-brand-ink'
                  }`}
                >
                  Exp ≤7h ({expiringCount})
                </button>
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-base">
              <thead className="bg-brand-bg text-sm uppercase text-brand-muted border-b border-brand-border">
                <tr>
                  <th className="px-4 py-3 font-extrabold">Bahan & Ref. Supplier</th>
                  <th className="px-4 py-3 font-extrabold">Stok</th>
                  <th className="px-4 py-3 font-extrabold">ROP</th>
                  <th className="px-4 py-3 font-extrabold">Status</th>
                  <th className="px-4 py-3 font-extrabold text-right">Ubah Stok Cepat</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {filteredIngredients.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-sm font-semibold text-brand-muted">
                      {stockSearch
                        ? `Bahan baku "${stockSearch}" tidak ditemukan.`
                        : 'Tidak ada data bahan baku pada filter ini.'}
                    </td>
                  </tr>
                ) : (
                  filteredIngredients.map((ing) => (
                    <tr key={ing.id} className={ing.is_low_stock ? 'bg-amber-50/70' : ''}>
                      <td className="px-4 py-3">
                        <p className="font-bold text-brand-ink">{ing.name}</p>
                        <p className="text-sm text-brand-muted">
                          Ref: {ing.supplier_name || '-'} · {formatRupiah(ing.unit_cost)}/{ing.unit}
                        </p>
                        {ing.used_in_menus && ing.used_in_menus.length > 0 && (
                          <p className="mt-1 text-xs font-semibold text-brand-dark">
                            Menu:{' '}
                            {ing.used_in_menus
                              .map((u) => `${u.menu_name} (${u.quantity_per_portion} ${u.unit})`)
                              .join(', ')}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 font-black tabular-nums">
                        {ing.current_stock} {ing.unit}
                      </td>
                      <td className="px-4 py-3 text-sm font-bold text-brand-muted tabular-nums">
                        {ing.reorder_point} {ing.unit}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 items-start">
                          {ing.is_low_stock ? (
                            <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-sm font-extrabold text-red-700">
                              KRITIS
                            </span>
                          ) : (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-extrabold text-emerald-800">
                              AMAN
                            </span>
                          )}
                          {ing.current_stock > 0 &&
                            ing.days_to_expiry !== null &&
                            ing.days_to_expiry >= 0 &&
                            ing.days_to_expiry <= 7 && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                                  ing.days_to_expiry <= 3
                                    ? 'bg-red-600 text-white'
                                    : 'bg-amber-400 text-amber-950'
                                }`}
                              >
                                {formatExpiryCountdown(ing.days_to_expiry)}
                              </span>
                            )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busyId === ing.id}
                            onClick={() => adjustStock(ing, -1)}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
                            title="Kurangi 1"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === ing.id}
                            onClick={() => adjustStock(ing, 5)}
                            className="inline-flex h-9 items-center gap-1 rounded-lg border border-brand-border bg-brand/30 px-2.5 text-sm font-extrabold text-brand-ink hover:bg-brand disabled:opacity-50"
                            title="Tambah 5"
                          >
                            <Plus className="h-3.5 w-3.5" />5
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Purchase Order Drafts */}
        <section className="xl:col-span-5 space-y-3">
          <h2 className="text-lg font-extrabold text-brand-ink">
            Draf Purchase Order Otomatis (Untuk Staf Purchasing)
          </h2>
          {purchaseOrders.length === 0 ? (
            <div className="rounded-2xl border border-brand-border bg-white p-6 text-center text-base text-brand-muted">
              Belum ada draf PO.
            </div>
          ) : (
            purchaseOrders.map((po) => {
              const nextStep = NEXT_PO_STEPS[po.status];
              return (
                <article
                  key={po.id}
                  className="rounded-2xl border border-brand-border bg-white p-4 shadow-sm space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-lg font-black text-brand-ink">{po.po_number}</h3>
                        <span className="rounded-full bg-brand/30 px-2.5 py-0.5 text-xs font-extrabold text-brand-ink">
                          {PO_STATUS_LABELS[po.status]}
                        </span>
                      </div>
                      <p className="text-sm text-brand-muted mt-0.5">
                        Ref. Supplier: <strong>{po.supplier_name || '-'}</strong> (
                        {po.supplier_contact || '-'})
                      </p>
                    </div>
                    <span className="text-base font-black text-brand-ink tabular-nums">
                      {formatRupiah(po.total_estimated_cost)}
                    </span>
                  </div>

                  <ul className="space-y-1 rounded-xl bg-brand-bg p-3 text-sm">
                    {po.items.map((item, idx) => (
                      <li key={idx} className="flex justify-between font-bold text-brand-ink">
                        <span>
                          {item.ingredient_name} ({item.qty} {item.unit})
                        </span>
                        <span className="tabular-nums">
                          {formatRupiah(item.estimated_subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-xs font-bold text-brand-muted">
                      Notifikasi: Staf Purchasing ({po.notification_status}) ·{' '}
                      {formatDateShort(po.created_at)}
                    </span>
                    <div className="flex items-center gap-2">
                      {!['RECEIVED', 'CANCELLED'].includes(po.status) && (
                        <button
                          type="button"
                          disabled={busyId === po.id}
                          onClick={() => resendAlert(po)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-brand-border px-2.5 text-sm font-bold text-brand-ink hover:bg-brand-bg"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Alert Purchasing
                        </button>
                      )}
                      {nextStep && (
                        <button
                          type="button"
                          disabled={busyId === po.id}
                          onClick={() => advancePO(po, nextStep.status)}
                          className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-brand-ink px-3 text-sm font-extrabold text-brand hover:opacity-90 disabled:opacity-50"
                        >
                          {nextStep.label}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </section>
      </div>

      {/* Purchasing Notification Inbox & Supplier Reference */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="lg:col-span-8 rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
              <BellRing className="h-5 w-5 text-amber-600" />
              Log Notifikasi Khusus Staf Purchasing
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  await api.markAllNotificationsRead();
                  await load();
                }}
                className="inline-flex items-center gap-1 text-sm font-extrabold text-brand-dark hover:underline"
              >
                <CheckCheck className="h-4 w-4" /> Tandai Semua Dibaca
              </button>
            )}
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-3 text-sm ${
                  n.is_read
                    ? 'border-brand-border bg-white text-brand-muted'
                    : 'border-amber-300 bg-amber-50 text-brand-ink'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-extrabold">{n.title}</span>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-brand-ink px-2 py-0.5 text-[11px] font-bold text-brand">
                      {n.channel}
                    </span>
                    <span className="text-xs font-semibold opacity-75">{n.recipient}</span>
                  </div>
                </div>
                <p className="mt-1 leading-relaxed">{n.message}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-4 rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
          <h2 className="text-lg font-extrabold text-brand-ink mb-3">
            Data Referensi Supplier (Internal PO)
          </h2>
          <p className="text-sm text-brand-muted mb-3">
            Hanya digunakan sebagai kontak referensi bagi staf purchasing saat menindaklanjuti draf
            PO.
          </p>
          <div className="space-y-2.5">
            {suppliers.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-brand-border bg-brand-bg/60 p-3 text-sm"
              >
                <p className="font-extrabold text-brand-ink">{s.name}</p>
                <p className="text-brand-muted mt-0.5">{s.contact_info}</p>
                <p className="text-xs font-bold text-brand-dark mt-1">
                  Lead time: {s.lead_time_days} hari
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Stock Movement Audit Trail (Auto-deduction from Completed Orders & Food Waste) */}
      <section className="rounded-2xl border border-brand-border bg-white shadow-sm overflow-hidden">
        <div className="border-b border-brand-border px-5 py-3.5 flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
            <History className="h-5 w-5 text-brand-dark" />
            Riwayat Pergerakan & Pengurangan Stok Otomatis
          </h2>
          <span className="text-sm font-bold text-brand-muted">
            Tersinkronisasi dengan Pesanan Selesai, Food Waste & PO Diterima
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-brand-bg uppercase text-brand-muted border-b border-brand-border">
              <tr>
                <th className="px-4 py-2.5 font-extrabold">Waktu</th>
                <th className="px-4 py-2.5 font-extrabold">Bahan</th>
                <th className="px-4 py-2.5 font-extrabold">Perubahan</th>
                <th className="px-4 py-2.5 font-extrabold">Sumber</th>
                <th className="px-4 py-2.5 font-extrabold">Keterangan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {movements.map((mv) => {
                const meta = MOVEMENT_LABELS[mv.movement_type];
                return (
                  <tr key={mv.id}>
                    <td className="px-4 py-2.5 text-brand-muted whitespace-nowrap tabular-nums">
                      {formatDateShort(mv.created_at)} {formatClock(mv.created_at)}
                    </td>
                    <td className="px-4 py-2.5 font-bold text-brand-ink">{mv.ingredient_name}</td>
                    <td
                      className={`px-4 py-2.5 font-black tabular-nums ${
                        mv.change_amount < 0 ? 'text-red-700' : 'text-emerald-700'
                      }`}
                    >
                      {mv.change_amount > 0 ? `+${mv.change_amount}` : mv.change_amount} {mv.unit}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className={`rounded-full px-2 py-0.5 font-extrabold ${meta.badge}`}>
                        {meta.label}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-brand-muted">{mv.notes}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
'use client';

import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ConnectionStatus } from '@/components/kitchen/ConnectionStatus';
import { ExpiryAlertBanner } from '@/components/kitchen/ExpiryAlertBanner';
import { StationFilterBar } from '@/components/kitchen/StationFilterBar';
import { StockAlertBanner } from '@/components/kitchen/StockAlertBanner';
import { CreateOrderDialog } from '@/components/orders/CreateOrderDialog';
import { OrderCard } from '@/components/orders/OrderCard';
import { PauseDialog } from '@/components/orders/PauseDialog';
import { StatusColumn } from '@/components/orders/StatusColumn';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { WasteEntryDialog } from '@/components/waste/WasteEntryDialog';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { api } from '@/lib/api';
import { loadDisplayPrefs, playOrderChime } from '@/lib/displayPrefs';
import { formatClockWithSeconds } from '@/lib/format';
import { Ingredient, KitchenStation, MenuItem, Order } from '@/types';

export default function TabletControlPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [stations, setStations] = useState<KitchenStation[]>([]);
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [selectedStation, setSelectedStation] = useState('ALL');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [loading, setLoading] = useState(true);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [pauseTarget, setPauseTarget] = useState<Order | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [showCreateOrder, setShowCreateOrder] = useState(false);
  const [showWasteDialog, setShowWasteDialog] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  }, []);

  const loadAll = useCallback(async () => {
    try {
      await api.ensureLocalDemoSession();
      const [ordRes, stRes, mnRes, ingRes] = await Promise.all([
        api.getOrders({ station: selectedStation }),
        api.getStations(),
        api.getMenus(),
        api.getIngredients(),
      ]);
      setOrders(ordRes.orders);
      setStations(stRes.stations);
      setMenus(mnRes.menus);
      setIngredients(ingRes.ingredients);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memuat data dapur');
    } finally {
      setLoading(false);
    }
  }, [selectedStation, showToast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // 1-second local countdown tick
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Live WebSocket sync
  const { connected } = useRealtimeSync(
    useCallback(
      (msg) => {
        if (msg.type === 'order.created' && loadDisplayPrefs().soundAlert) {
          playOrderChime();
        }
        if (
          msg.type.startsWith('order.') ||
          msg.type === 'schedule.recalculated' ||
          msg.type === 'menu.updated' ||
          msg.type === 'stock.updated' ||
          msg.type === 'stock.low_alert' ||
          msg.type === 'waste.recorded'
        ) {
          loadAll();
        }
      },
      [loadAll]
    )
  );

  async function handleStatusChange(
    orderId: string,
    status: 'COOKING' | 'READY' | 'COMPLETED' | 'CANCELLED'
  ) {
    setBusyOrderId(orderId);
    try {
      const res = await api.updateOrderStatus(orderId, status);
      await loadAll();
      if (status === 'COMPLETED' && res.stock_deduction && res.stock_deduction.deducted.length > 0) {
        const summaryItems = res.stock_deduction.deducted
          .slice(0, 3)
          .map((d) => `${d.ingredient_name} -${d.deducted_amount} ${d.unit}`)
          .join(', ');
        const poNotice =
          res.stock_deduction.triggered_pos.length > 0
            ? ` | Alert & Draf PO otomatis dikirim ke Staf Purchasing!`
            : '';
        showToast(
          `Pesanan selesai — stok ${res.stock_deduction.deducted.length} bahan otomatis berkurang (${summaryItems}${res.stock_deduction.deducted.length > 3 ? ', ...' : ''})${poNotice}`
        );
      } else {
        const labelMap = {
          COOKING: 'Pesanan dipindah ke COOKING',
          READY: 'Pesanan ditandai READY & durasi stasiun tercatat',
          COMPLETED: 'Pesanan selesai diantar',
          CANCELLED: 'Pesanan dibatalkan',
        };
        showToast(labelMap[status]);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status');
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handlePause(orderId: string, reason: string) {
    setBusyOrderId(orderId);
    try {
      await api.pauseOrder(orderId, reason);
      await loadAll();
      showToast('Pesanan berhasil dijeda');
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleResume(orderId: string) {
    setBusyOrderId(orderId);
    try {
      await api.resumeOrder(orderId);
      await loadAll();
      showToast('Pesanan dilanjutkan kembali');
    } finally {
      setBusyOrderId(null);
    }
  }

  const queueOrders = orders.filter((o) => o.status === 'QUEUE');
  const cookingOrders = orders.filter((o) => o.status === 'COOKING');
  const readyOrders = orders.filter((o) => o.status === 'READY');
  const pausedOrders = orders.filter((o) => o.status === 'PAUSED');
  const lowStockItems = ingredients.filter((i) => i.is_low_stock);

  return (
    <div className="space-y-4">
      {/* Control Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-border bg-white p-3.5 shadow-sm">
        <StationFilterBar
          stations={stations}
          selected={selectedStation}
          onSelect={setSelectedStation}
        />

        <div className="flex flex-wrap items-center gap-2">
          <span className="tabular-nums rounded-xl bg-brand-bg border border-brand-border px-3 py-2 text-base font-black text-brand-ink">
            {formatClockWithSeconds(new Date(nowMs))}
          </span>
          <ConnectionStatus connected={connected} />

          <button
            type="button"
            onClick={() => setShowWasteDialog(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 text-sm font-extrabold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-4 w-4" />
            Catat Waste
          </button>

          <button
            type="button"
            onClick={() => setShowCreateOrder(true)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-brand px-4 text-sm font-extrabold text-brand-ink shadow-sm hover:bg-brand-dark hover:text-white"
          >
            <Plus className="h-4 w-4" />
            Pesanan Baru
          </button>

          <button
            type="button"
            onClick={loadAll}
            className="inline-flex min-h-[42px] items-center justify-center rounded-xl border border-brand-border bg-white px-3 text-brand-muted hover:text-brand-ink"
            title="Muat ulang"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Critical Stock & Expiry Banners */}
      <StockAlertBanner lowStockItems={lowStockItems} />
      <ExpiryAlertBanner
        ingredients={ingredients}
        compact
        actionHref="/waste"
        actionLabel="Cek Kedaluwarsa"
      />

      {/* Toast Feedback */}
      {toast && (
        <div className="rounded-xl bg-brand-ink px-4 py-2.5 text-base font-bold text-brand shadow-md">
          {toast}
        </div>
      )}

      {/* Main 3-Column KDS Board */}
      {loading ? (
        <div className="rounded-2xl border border-brand-border bg-white p-10 text-center text-base font-bold text-brand-muted">
          Memuat antrean dapur dari server lokal...
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <StatusColumn
            title="Queue (Antrean Prioritas)"
            count={queueOrders.length}
            accentClass="bg-brand/25 border-brand"
            badgeClass="bg-brand-ink text-brand"
          >
            {queueOrders.length === 0 ? (
              <p className="py-8 text-center text-base font-semibold text-brand-muted">
                Tidak ada pesanan menunggu.
              </p>
            ) : (
              queueOrders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  nowMs={nowMs}
                  busy={busyOrderId === order.id}
                  onStartCooking={(id) => handleStatusChange(id, 'COOKING')}
                  onMarkReady={(id) => handleStatusChange(id, 'READY')}
                  onComplete={(id) => handleStatusChange(id, 'COMPLETED')}
                  onPauseClick={setPauseTarget}
                  onResume={handleResume}
                  onCancelClick={setCancelTarget}
                />
              ))
            )}
          </StatusColumn>

          <StatusColumn
            title="Cooking (Sedang Dimasak)"
            count={cookingOrders.length}
            accentClass="bg-amber-100 border-amber-300"
            badgeClass="bg-amber-600 text-white"
          >
            {cookingOrders.length === 0 ? (
              <p className="py-8 text-center text-base font-semibold text-brand-muted">
                Belum ada pesanan yang sedang dimasak.
              </p>
            ) : (
              cookingOrders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  nowMs={nowMs}
                  busy={busyOrderId === order.id}
                  onStartCooking={(id) => handleStatusChange(id, 'COOKING')}
                  onMarkReady={(id) => handleStatusChange(id, 'READY')}
                  onComplete={(id) => handleStatusChange(id, 'COMPLETED')}
                  onPauseClick={setPauseTarget}
                  onResume={handleResume}
                  onCancelClick={setCancelTarget}
                />
              ))
            )}
          </StatusColumn>

          <StatusColumn
            title="Ready (Siap Saji)"
            count={readyOrders.length}
            accentClass="bg-lime-100 border-lime-300"
            badgeClass="bg-lime-700 text-white"
          >
            {readyOrders.length === 0 ? (
              <p className="py-8 text-center text-base font-semibold text-brand-muted">
                Belum ada pesanan siap antar.
              </p>
            ) : (
              readyOrders.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  nowMs={nowMs}
                  busy={busyOrderId === order.id}
                  onStartCooking={(id) => handleStatusChange(id, 'COOKING')}
                  onMarkReady={(id) => handleStatusChange(id, 'READY')}
                  onComplete={(id) => handleStatusChange(id, 'COMPLETED')}
                  onPauseClick={setPauseTarget}
                  onResume={handleResume}
                  onCancelClick={setCancelTarget}
                />
              ))
            )}
          </StatusColumn>
        </div>
      )}

      {/* Paused Orders Section */}
      {pausedOrders.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-slate-300 bg-slate-100/80 p-4">
          <h2 className="text-base font-extrabold uppercase tracking-wide text-slate-700">
            Pesanan Dijeda ({pausedOrders.length}) — Tidak Masuk Antrean Aktif
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {pausedOrders.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                nowMs={nowMs}
                busy={busyOrderId === order.id}
                onStartCooking={(id) => handleStatusChange(id, 'COOKING')}
                onMarkReady={(id) => handleStatusChange(id, 'READY')}
                onComplete={(id) => handleStatusChange(id, 'COMPLETED')}
                onPauseClick={setPauseTarget}
                onResume={handleResume}
                onCancelClick={setCancelTarget}
              />
            ))}
          </div>
        </section>
      )}

      {/* Dialogs */}
      <PauseDialog
        order={pauseTarget}
        onClose={() => setPauseTarget(null)}
        onConfirm={handlePause}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        title="Batalkan Pesanan?"
        message={`Pesanan ${cancelTarget?.customer_label || ''} akan dibatalkan dan dihapus dari antrean aktif.`}
        confirmLabel="Ya, Batalkan"
        danger
        onClose={() => setCancelTarget(null)}
        onConfirm={() => {
          if (cancelTarget) handleStatusChange(cancelTarget.id, 'CANCELLED');
        }}
      />

      <CreateOrderDialog
        open={showCreateOrder}
        menus={menus}
        onClose={() => setShowCreateOrder(false)}
        onCreate={async (payload) => {
          await api.createManualOrder(payload);
          await loadAll();
          showToast('Pesanan baru masuk antrean prioritas');
        }}
      />

      <WasteEntryDialog
        open={showWasteDialog}
        ingredients={ingredients}
        menus={menus}
        onClose={() => setShowWasteDialog(false)}
        onSubmitIngredient={async (payload) => {
          const res = await api.recordWaste(payload);
          await loadAll();
          const poMsg = res.stock_update?.auto_po?.created
            ? ' & Draf PO otomatis dikirim ke Staf Purchasing!'
            : '';
          showToast(`Pemborosan bahan tercatat${poMsg}`);
        }}
        onSubmitMenu={async (payload) => {
          const res = await api.recordMenuWaste(payload);
          await loadAll();
          const poMsg =
            res.triggered_pos.length > 0
              ? ' & Draf PO otomatis dikirim ke Staf Purchasing!'
              : '';
          showToast(
            `Gagal masak ${res.portions_wasted}x ${res.menu_name} tercatat (${res.waste_logs.length} bahan dikurangi)${poMsg}`
          );
        }}
      />
    </div>
  );
}

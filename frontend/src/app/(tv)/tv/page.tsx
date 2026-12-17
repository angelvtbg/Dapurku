'use client';

import {
  AlertTriangle,
  ChefHat,
  Maximize2,
  Minimize2,
  Moon,
  Sun,
  Tablet,
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import { KioskOrderTile } from '@/components/kiosk/KioskOrderTile';
import { ConnectionStatus } from '@/components/kitchen/ConnectionStatus';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { api } from '@/lib/api';
import {
  DISPLAY_PREFS_EVENT,
  DisplayPrefs,
  loadDisplayPrefs,
  playOrderChime,
} from '@/lib/displayPrefs';
import { formatClockWithSeconds } from '@/lib/format';
import { BottleneckResponse, Ingredient, KitchenStation, Order } from '@/types';

function TVKioskBoard() {
  const searchParams = useSearchParams();
  const initialStation = (searchParams.get('station') || 'ALL').toUpperCase();

  const [selectedStation, setSelectedStation] = useState(initialStation);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stations, setStations] = useState<KitchenStation[]>([]);
  const [lowStock, setLowStock] = useState<Ingredient[]>([]);
  const [expiringItems, setExpiringItems] = useState<Ingredient[]>([]);
  const [bottlenecks, setBottlenecks] = useState<BottleneckResponse | null>(null);
  const [darkTheme, setDarkTheme] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [kitchenName, setKitchenName] = useState('DAPURKU KDS');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const prefs = loadDisplayPrefs();
    setDarkTheme(prefs.themeMode === 'dark');
    const onPrefs = (e: Event) => {
      const detail = (e as CustomEvent<DisplayPrefs>).detail;
      if (detail) setDarkTheme(detail.themeMode === 'dark');
    };
    window.addEventListener(DISPLAY_PREFS_EVENT, onPrefs);
    return () => window.removeEventListener(DISPLAY_PREFS_EVENT, onPrefs);
  }, []);

  const loadKioskData = useCallback(async () => {
    try {
      const [ordRes, stRes, ingRes, bnRes, setRes] = await Promise.all([
        api.getOrders({ station: selectedStation, kioskReadOnly: true }),
        api.getStations(true),
        api.getIngredients(true),
        api.getBottlenecks(7, true),
        api.getSettings(true),
      ]);
      if (setRes.settings?.kitchen_name) {
        setKitchenName(`${setRes.settings.kitchen_name} KDS`);
      }
      setOrders(ordRes.orders);
      setStations(stRes.stations);
      setLowStock(ingRes.ingredients.filter((i) => i.is_low_stock));
      setExpiringItems(
        ingRes.ingredients
          .filter(
            (i) =>
              i.current_stock > 0 &&
              i.days_to_expiry !== null &&
              i.days_to_expiry >= 0 &&
              i.days_to_expiry <= 7
          )
          .sort((a, b) => (a.days_to_expiry ?? 999) - (b.days_to_expiry ?? 999))
      );
      setBottlenecks(bnRes);
    } catch {
      // Keep cached display state during brief network drop
    }
  }, [selectedStation]);

  useEffect(() => {
    loadKioskData();
    const fallbackMs = Number(process.env.NEXT_PUBLIC_TV_REFRESH_FALLBACK_MS || 30000);
    const poll = setInterval(loadKioskData, fallbackMs);
    return () => clearInterval(poll);
  }, [loadKioskData]);

  // 1-second clock & countdown tick
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Screen Wake Lock so kitchen TV never sleeps
  useEffect(() => {
    let wakeLock: { release?: () => Promise<void> } | null = null;
    async function requestWakeLock() {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {
        // Wake lock unsupported or denied
      }
    }
    requestWakeLock();
    return () => {
      wakeLock?.release?.().catch(() => {});
    };
  }, []);

  const { connected } = useRealtimeSync(
    useCallback(
      (msg) => {
        if (msg.type === 'order.created' && loadDisplayPrefs().soundAlert) {
          playOrderChime();
        }
        if (
          msg.type.startsWith('order.') ||
          msg.type === 'schedule.recalculated' ||
          msg.type === 'stock.updated' ||
          msg.type === 'stock.low_alert' ||
          msg.type === 'analytics.bottleneck_detected' ||
          msg.type === 'settings.updated'
        ) {
          loadKioskData();
        }
      },
      [loadKioskData]
    )
  );

  function toggleFullscreen() {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  }

  const queueOrders = orders.filter((o) => o.status === 'QUEUE');
  const cookingOrders = orders.filter((o) => o.status === 'COOKING');
  const readyOrders = orders.filter((o) => o.status === 'READY');

  return (
    <div
      className={`min-h-screen flex flex-col justify-between transition-colors ${
        darkTheme ? 'bg-brand-kiosk text-white' : 'bg-brand-bg text-brand-ink'
      }`}
    >
      {/* Top Kiosk Header (Minimal, High-Contrast, Glanceable) */}
      <header
        className={`flex flex-wrap items-center justify-between gap-4 border-b px-6 py-4 ${
          darkTheme ? 'border-teal-800/80 bg-[#0B1B18]' : 'border-brand-border bg-white'
        }`}
      >
        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-brand p-2.5 text-brand-ink">
            <ChefHat className="h-7 w-7" />
          </div>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
                {kitchenName}{' '}
                <span className="text-brand">
                  — {selectedStation === 'ALL' ? 'SEMUA STASIUN' : `STASIUN ${selectedStation}`}
                </span>
              </h1>
              <span
                className={`hidden lg:inline-block rounded-full px-3 py-1 text-sm font-extrabold ${
                  darkTheme ? 'bg-white/10 text-teal-200' : 'bg-brand-bg text-brand-muted'
                }`}
              >
                GLANCEABLE TV KIOSK (READ-ONLY)
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Discreet station switcher for TV mounting setup */}
          <select
            aria-label="Filter stasiun layar TV"
            value={selectedStation}
            onChange={(e) => setSelectedStation(e.target.value)}
            className={`rounded-xl border px-3 py-2 text-base font-bold ${
              darkTheme
                ? 'border-teal-700 bg-brand-kioskCard text-white'
                : 'border-brand-border bg-white text-brand-ink'
            }`}
          >
            <option value="ALL">Semua Stasiun</option>
            {stations.map((s) => (
              <option key={s.id} value={s.code}>
                {s.code} — {s.name}
              </option>
            ))}
          </select>

          <ConnectionStatus connected={connected} dark={darkTheme} />

          <span className="tabular-nums text-3xl font-black tracking-wider sm:text-4xl">
            {formatClockWithSeconds(new Date(nowMs))}
          </span>

          <button
            type="button"
            onClick={() => setDarkTheme((d) => !d)}
            className={`rounded-xl p-2.5 ${
              darkTheme ? 'bg-white/10 text-brand hover:bg-white/20' : 'bg-brand-bg text-brand-ink'
            }`}
            title="Ganti tema kontras TV"
          >
            {darkTheme ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className={`rounded-xl p-2.5 ${
              darkTheme ? 'bg-white/10 text-brand hover:bg-white/20' : 'bg-brand-bg text-brand-ink'
            }`}
            title="Mode Layar Penuh"
          >
            {isFullscreen ? <Minimize2 className="h-5 w-5" /> : <Maximize2 className="h-5 w-5" />}
          </button>

          <Link
            href="/control"
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-extrabold ${
              darkTheme
                ? 'bg-white/10 text-teal-100 hover:bg-white/20'
                : 'border border-brand-border bg-white text-brand-ink'
            }`}
          >
            <Tablet className="h-4 w-4" />
            <span>Mode Tablet</span>
          </Link>
        </div>
      </header>

      {/* Main 3-Column Giant Board */}
      <main className="grid flex-1 grid-cols-1 gap-5 p-5 lg:grid-cols-3">
        {/* QUEUE */}
        <section
          className={`flex flex-col rounded-3xl border-2 overflow-hidden ${
            darkTheme ? 'border-brand/40 bg-[#0D201D]' : 'border-brand bg-white/80'
          }`}
        >
          <div className="flex items-center justify-between bg-brand px-5 py-3.5 text-brand-ink">
            <h2 className="text-2xl font-black tracking-wider uppercase">QUEUE</h2>
            <span className="rounded-full bg-brand-ink px-4 py-0.5 text-2xl font-black text-brand tabular-nums">
              {queueOrders.length}
            </span>
          </div>
          <div className="flex-1 space-y-4 p-4">
            {queueOrders.length === 0 ? (
              <p className="py-12 text-center text-xl font-bold opacity-50">Antrean kosong</p>
            ) : (
              queueOrders.map((order) => (
                <KioskOrderTile key={order.id} order={order} nowMs={nowMs} darkTheme={darkTheme} />
              ))
            )}
          </div>
        </section>

        {/* COOKING */}
        <section
          className={`flex flex-col rounded-3xl border-2 overflow-hidden ${
            darkTheme ? 'border-amber-400/50 bg-[#0D201D]' : 'border-amber-400 bg-white/80'
          }`}
        >
          <div className="flex items-center justify-between bg-amber-400 px-5 py-3.5 text-black">
            <h2 className="text-2xl font-black tracking-wider uppercase">COOKING</h2>
            <span className="rounded-full bg-black px-4 py-0.5 text-2xl font-black text-amber-300 tabular-nums">
              {cookingOrders.length}
            </span>
          </div>
          <div className="flex-1 space-y-4 p-4">
            {cookingOrders.length === 0 ? (
              <p className="py-12 text-center text-xl font-bold opacity-50">Tidak ada proses masak</p>
            ) : (
              cookingOrders.map((order) => (
                <KioskOrderTile key={order.id} order={order} nowMs={nowMs} darkTheme={darkTheme} />
              ))
            )}
          </div>
        </section>

        {/* READY */}
        <section
          className={`flex flex-col rounded-3xl border-2 overflow-hidden ${
            darkTheme ? 'border-lime-500/50 bg-[#0D201D]' : 'border-lime-500 bg-white/80'
          }`}
        >
          <div className="flex items-center justify-between bg-lime-500 px-5 py-3.5 text-black">
            <h2 className="text-2xl font-black tracking-wider uppercase">READY</h2>
            <span className="rounded-full bg-black px-4 py-0.5 text-2xl font-black text-lime-300 tabular-nums">
              {readyOrders.length}
            </span>
          </div>
          <div className="flex-1 space-y-4 p-4">
            {readyOrders.length === 0 ? (
              <p className="py-12 text-center text-xl font-bold opacity-50">Belum ada siap saji</p>
            ) : (
              readyOrders.map((order) => (
                <KioskOrderTile key={order.id} order={order} nowMs={nowMs} darkTheme={darkTheme} />
              ))
            )}
          </div>
        </section>
      </main>

      {/* Bottom Operational Info Ticker (Bottleneck + Low Stock Alerts) */}
      <footer
        className={`flex flex-wrap items-center justify-between gap-4 border-t px-6 py-3.5 text-lg font-extrabold ${
          darkTheme ? 'border-teal-800 bg-[#0B1B18]' : 'border-brand-border bg-white'
        }`}
      >
        <div className="flex flex-wrap items-center gap-4">
          {bottlenecks?.summary_banner ? (
            <span className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-1.5 text-white">
              <AlertTriangle className="h-5 w-5" />
              <span>BOTTLENECK: {bottlenecks.summary_banner}</span>
            </span>
          ) : (
            <span className="text-emerald-400">Kecepatan semua stasiun normal</span>
          )}

          {lowStock.length > 0 && (
            <span className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-1.5 text-black">
              <AlertTriangle className="h-5 w-5" />
              <span>
                STOK KRITIS: {lowStock.map((i) => `${i.name} (${i.current_stock} ${i.unit})`).join(' · ')}
              </span>
            </span>
          )}

          {expiringItems
            .filter((i) => (i.days_to_expiry ?? 999) <= 3)
            .slice(0, 3)
            .map((i) => (
              <span
                key={`tv-red-${i.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-1.5 text-white"
              >
                <AlertTriangle className="h-5 w-5" />
                <span>
                  EXP MERAH: {i.name} (
                  {i.days_to_expiry! <= 0 ? 'Hari ini!' : `${i.days_to_expiry}h`})
                </span>
              </span>
            ))}

          {expiringItems
            .filter((i) => (i.days_to_expiry ?? 999) >= 4 && (i.days_to_expiry ?? 999) <= 7)
            .slice(0, 2)
            .map((i) => (
              <span
                key={`tv-yel-${i.id}`}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-300 px-4 py-1.5 text-black"
              >
                <AlertTriangle className="h-5 w-5" />
                <span>
                  EXP KUNING: {i.name} ({i.days_to_expiry}h)
                </span>
              </span>
            ))}
        </div>

        <span className="text-sm font-bold opacity-70">
          Tampilan TV Kiosk bersifat Read-Only · Kendali status dilakukan dari Tablet Dapur
        </span>
      </footer>
    </div>
  );
}

export default function TVKioskPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-brand-kiosk text-white flex items-center justify-center text-2xl font-bold">
          Memuat Glanceable TV Kitchen Display...
        </div>
      }
    >
      <TVKioskBoard />
    </Suspense>
  );
}

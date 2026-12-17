'use client';

import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Flame,
  RefreshCw,
  SlidersHorizontal,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { BottleneckHeatmap } from '@/components/analytics/BottleneckHeatmap';
import { PrepTimeBarChart } from '@/components/analytics/PrepTimeBarChart';
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { api } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/format';
import { BottleneckResponse, MenuPrepAnalyticsItem, PrepTimeAnalytics } from '@/types';

export default function KitchenAnalyticsPage() {
  const { user } = useAuth(true);
  const [days, setDays] = useState(7);
  const [analytics, setAnalytics] = useState<PrepTimeAnalytics | null>(null);
  const [bottlenecks, setBottlenecks] = useState<BottleneckResponse | null>(null);
  const [calibratingId, setCalibratingId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const canCalibrateMenu = user?.role === 'HEAD_CHEF' || user?.role === 'ADMIN';

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 4000);
  }, []);

  const load = useCallback(async () => {
    await api.ensureLocalDemoSession();
    const [aRes, bRes] = await Promise.all([
      api.getPrepTimeAnalytics(days),
      api.getBottlenecks(days),
    ]);
    setAnalytics(aRes.analytics);
    setBottlenecks(bRes);
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  useRealtimeSync(
    useCallback(
      (msg) => {
        if (
          msg.type === 'order.status_changed' ||
          msg.type === 'menu.updated' ||
          msg.type === 'analytics.bottleneck_detected' ||
          msg.type === 'settings.updated'
        ) {
          load();
        }
      },
      [load]
    )
  );

  async function handleCalibrateMenu(m: MenuPrepAnalyticsItem) {
    if (!canCalibrateMenu) return;
    setCalibratingId(m.menu_id);
    try {
      const suggestedStd = Math.max(
        1,
        Math.round(m.avg_prep_minutes - m.prep_buffer_minutes)
      );
      await api.updateMenu(m.menu_id, {
        standard_duration_minutes: suggestedStd,
      });
      await load();
      showToast(
        `Durasi standar "${m.menu_name}" dikalibrasi menjadi ${suggestedStd} mnt (+${m.prep_buffer_minutes} mnt buffer) sesuai riwayat aktual.`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengkalibrasi durasi menu');
    } finally {
      setCalibratingId(null);
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-block rounded-full bg-red-100 px-3 py-0.5 text-sm font-extrabold text-red-800">
              Stakeholder: Head Chef &amp; Manajer Operasional
            </span>
            {user && (
              <span className="inline-block rounded-full bg-brand-bg border border-brand-border px-3 py-0.5 text-xs font-extrabold text-brand-ink">
                Role Aktif: {ROLE_LABELS[user.role]}
                {!canCalibrateMenu && ' (Lihat Saja)'}
              </span>
            )}
          </div>
          <h1 className="mt-1 text-3xl font-black text-brand-ink flex items-center gap-2">
            <Activity className="h-6 w-6 text-red-600" />
            Kitchen Bottleneck &amp; Prep-Time Analytics
          </h1>
          <p className="text-base text-brand-muted">
            Dihitung langsung dari riwayat pesanan nyata (<code>READY</code> /{' '}
            <code>COMPLETED</code>) per stasiun, jam operasional, dan menu untuk evaluasi alur
            kerja serta kalibrasi durasi masak.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-brand-border bg-white p-1">
            {[1, 7, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-lg px-3 py-1.5 text-sm font-extrabold ${
                  days === d ? 'bg-brand text-brand-ink' : 'text-brand-muted'
                }`}
              >
                {d === 1 ? 'Hari Ini' : `${d} Hari`}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={load}
            className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-brand-border bg-white px-3 text-brand-muted hover:text-brand-ink"
            title="Muat ulang dari riwayat"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
          <Link
            href="/menus"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-ink px-3.5 text-sm font-extrabold text-brand hover:opacity-90"
          >
            Kelola Menu
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-brand-ink px-4 py-2.5 text-base font-bold text-brand">
          {toast}
        </div>
      )}

      {/* KPIs */}
      {analytics && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
            <p className="text-sm font-extrabold uppercase text-brand-muted">
              Rata-Rata Waktu Masak Keseluruhan
            </p>
            <p className="mt-2 text-4xl font-black text-brand-ink tabular-nums">
              {analytics.summary.overall_avg_prep_minutes} mnt
            </p>
            <p className="mt-1 text-sm text-brand-muted">
              Dari {analytics.summary.total_completed_orders} pesanan riwayat nyata (Ready/Selesai)
            </p>
          </div>

          <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-extrabold uppercase text-red-700">
              Stasiun Terdeteksi Bottleneck
            </p>
            <p className="mt-2 text-4xl font-black text-red-600 tabular-nums">
              {analytics.summary.active_bottleneck_stations} Stasiun
            </p>
            <p className="mt-1 text-sm text-brand-muted">
              Melewati ambang {analytics.summary.bottleneck_threshold_pct ?? 125}% target durasi
              standar
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-extrabold uppercase text-amber-800">
              Slot Jam Sibuk Kritis
            </p>
            <p className="mt-2 text-4xl font-black text-amber-700 tabular-nums">
              {bottlenecks?.count || 0} Slot Jam
            </p>
            <p className="mt-1 text-sm text-brand-muted truncate">
              {bottlenecks?.summary_banner || 'Tidak ada bottleneck aktif'}
            </p>
          </div>
        </div>
      )}

      {/* Prep-Time Bar Chart + Bottleneck Action Recommendations */}
      {analytics && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="lg:col-span-7 rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
            <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2 mb-4">
              <Flame className="h-5 w-5 text-amber-600" />
              Rata-Rata Kecepatan Masak per Stasiun vs Target
            </h2>
            <PrepTimeBarChart stations={analytics.stations} />
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
            <h2 className="text-lg font-extrabold text-red-800 flex items-center gap-2 mb-3">
              <Users className="h-5 w-5 text-red-600" />
              Rekomendasi Alur Kerja &amp; Personel
            </h2>
            {!bottlenecks || bottlenecks.bottlenecks.length === 0 ? (
              <p className="text-base text-brand-muted">
                Seluruh stasiun beroperasi dalam batas kecepatan target.
              </p>
            ) : (
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {bottlenecks.bottlenecks.map((b, idx) => (
                  <div
                    key={`${b.station_id}-${b.hour_bucket}-${idx}`}
                    className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-sm"
                  >
                    <div className="flex items-center justify-between font-extrabold text-red-900">
                      <span className="flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4 text-red-600" />
                        {b.station_name} · Jam {b.hour_label}
                      </span>
                      <span className="rounded-full bg-red-600 px-2 py-0.5 text-white tabular-nums">
                        {b.avg_prep_minutes}m (+{b.deviation_pct}%)
                      </span>
                    </div>
                    <p className="mt-1.5 font-semibold text-red-950 leading-relaxed">
                      {b.recommendation}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Per-Menu Actual Prep-Time vs Target (Synced with /menus & HEAD_CHEF calibration) */}
      {analytics && (
        <section className="rounded-2xl border border-brand-border bg-white shadow-sm overflow-hidden">
          <div className="border-b border-brand-border px-5 py-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
                <UtensilsCrossed className="h-5 w-5 text-brand-dark" />
                Kecepatan Masak Aktual per Menu (Riwayat Nyata)
              </h2>
              <p className="text-sm text-brand-muted">
                Perbandingan durasi masak aktual terhadap target standar menu.{' '}
                {canCalibrateMenu
                  ? 'Head Chef / Admin dapat langsung mengkalibrasi durasi menu.'
                  : 'Kalibrasi durasi hanya tersedia untuk Head Chef & Admin.'}
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-base">
              <thead className="bg-brand-bg text-sm uppercase text-brand-muted border-b border-brand-border">
                <tr>
                  <th className="px-4 py-3 font-extrabold">Menu</th>
                  <th className="px-4 py-3 font-extrabold">Stasiun</th>
                  <th className="px-4 py-3 font-extrabold">Pesanan / Porsi</th>
                  <th className="px-4 py-3 font-extrabold">Target Menu</th>
                  <th className="px-4 py-3 font-extrabold">Rata-Rata Aktual</th>
                  <th className="px-4 py-3 font-extrabold">Deviasi</th>
                  {canCalibrateMenu && (
                    <th className="px-4 py-3 font-extrabold text-right">Kalibrasi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-border">
                {!analytics.menus || analytics.menus.length === 0 ? (
                  <tr>
                    <td
                      colSpan={canCalibrateMenu ? 7 : 6}
                      className="px-4 py-8 text-center text-sm font-semibold text-brand-muted"
                    >
                      Belum ada pesanan selesai/siap saji pada periode ini.
                    </td>
                  </tr>
                ) : (
                  analytics.menus.map((m) => (
                    <tr key={m.menu_id} className={m.is_bottleneck ? 'bg-red-50/50' : ''}>
                      <td className="px-4 py-3 font-bold text-brand-ink">{m.menu_name}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-lg bg-brand-ink px-2 py-0.5 text-xs font-extrabold text-brand">
                          {m.station_code}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm font-bold tabular-nums">
                        {m.completed_orders_count} ord ({m.total_portions} porsi)
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-brand-muted tabular-nums">
                        {m.standard_duration_minutes}m + {m.prep_buffer_minutes}m (
                        {m.target_total_minutes}m)
                      </td>
                      <td className="px-4 py-3 font-black text-brand-ink tabular-nums">
                        {m.avg_prep_minutes} mnt
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold tabular-nums ${
                            m.is_bottleneck
                              ? 'bg-red-600 text-white'
                              : m.deviation_pct > 0
                                ? 'bg-amber-200 text-amber-950'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {m.deviation_pct > 0 ? `+${m.deviation_pct}%` : `${m.deviation_pct}%`}
                        </span>
                      </td>
                      {canCalibrateMenu && (
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            disabled={
                              calibratingId === m.menu_id ||
                              Math.round(m.avg_prep_minutes - m.prep_buffer_minutes) ===
                                m.standard_duration_minutes
                            }
                            onClick={() => handleCalibrateMenu(m)}
                            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-brand-border bg-white px-3 text-xs font-extrabold text-brand-ink hover:bg-brand/30 disabled:opacity-40"
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            {calibratingId === m.menu_id ? 'Menyimpan...' : 'Kalibrasi ke Aktual'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Hourly Bottleneck Heatmap */}
      {analytics && (
        <section className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-extrabold text-brand-ink">
                Heatmap Kecepatan Masak per Jam Operasional
              </h2>
              <p className="text-sm text-brand-muted">
                Sel merah menandakan lonjakan durasi masak (bottleneck) pada jam sibuk tertentu.
              </p>
            </div>
            <div className="flex items-center gap-2 text-sm font-bold">
              <span className="rounded bg-brand/35 px-2 py-1 text-brand-ink">Normal</span>
              <span className="rounded bg-amber-200 px-2 py-1 text-amber-950">Waspada</span>
              <span className="rounded bg-red-600 px-2 py-1 text-white">Bottleneck</span>
            </div>
          </div>
          <BottleneckHeatmap stations={analytics.stations} hourly={analytics.hourly} />
        </section>
      )}
    </div>
  );
}

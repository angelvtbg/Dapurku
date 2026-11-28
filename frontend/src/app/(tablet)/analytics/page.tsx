'use client';

import { Activity, AlertTriangle, ArrowRight, Flame, Users } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { BottleneckHeatmap } from '@/components/analytics/BottleneckHeatmap';
import { PrepTimeBarChart } from '@/components/analytics/PrepTimeBarChart';
import { api } from '@/lib/api';
import { BottleneckResponse, PrepTimeAnalytics } from '@/types';

export default function KitchenAnalyticsPage() {
  const [days, setDays] = useState(7);
  const [analytics, setAnalytics] = useState<PrepTimeAnalytics | null>(null);
  const [bottlenecks, setBottlenecks] = useState<BottleneckResponse | null>(null);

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

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-block rounded-full bg-red-100 px-3 py-0.5 text-xs font-extrabold text-red-800">
            Stakeholder: Head Chef &amp; Manajer Operasional
          </span>
          <h1 className="mt-1 text-2xl font-black text-brand-ink flex items-center gap-2">
            <Activity className="h-6 w-6 text-red-600" />
            Kitchen Bottleneck &amp; Prep-Time Analytics
          </h1>
          <p className="text-sm text-brand-muted">
            Analisis kecepatan masak per stasiun dari layar KDS hingga siap saji untuk mendeteksi
            lonjakan durasi pada jam sibuk dan mengevaluasi alur kerja / kebutuhan personel.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl border border-brand-border bg-white p-1">
            {[1, 7, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-lg px-3 py-1.5 text-xs font-extrabold ${
                  days === d ? 'bg-brand text-brand-ink' : 'text-brand-muted'
                }`}
              >
                {d === 1 ? 'Hari Ini' : `${d} Hari`}
              </button>
            ))}
          </div>
          <Link
            href="/menus"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-ink px-3.5 text-xs font-extrabold text-brand hover:opacity-90"
          >
            Kalibrasi Durasi Menu
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {/* KPIs */}
      {analytics && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
            <p className="text-xs font-extrabold uppercase text-brand-muted">
              Rata-Rata Waktu Masak Keseluruhan
            </p>
            <p className="mt-2 text-3xl font-black text-brand-ink tabular-nums">
              {analytics.summary.overall_avg_prep_minutes} mnt
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Dari {analytics.summary.total_completed_orders} pesanan siap saji tercatat
            </p>
          </div>

          <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-extrabold uppercase text-red-700">
              Stasiun Terdeteksi Bottleneck
            </p>
            <p className="mt-2 text-3xl font-black text-red-600 tabular-nums">
              {analytics.summary.active_bottleneck_stations} Stasiun
            </p>
            <p className="mt-1 text-xs text-brand-muted">
              Melewati ambang 125% target durasi standar
            </p>
          </div>

          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
            <p className="text-xs font-extrabold uppercase text-amber-800">
              Slot Jam Sibuk Kritis
            </p>
            <p className="mt-2 text-3xl font-black text-amber-700 tabular-nums">
              {bottlenecks?.count || 0} Slot Jam
            </p>
            <p className="mt-1 text-xs text-brand-muted truncate">
              {bottlenecks?.summary_banner || 'Tidak ada bottleneck aktif'}
            </p>
          </div>
        </div>
      )}

      {/* Prep-Time Bar Chart + Bottleneck Action Recommendations */}
      {analytics && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <section className="lg:col-span-7 rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
            <h2 className="text-base font-extrabold text-brand-ink flex items-center gap-2 mb-4">
              <Flame className="h-5 w-5 text-amber-600" />
              Rata-Rata Kecepatan Masak per Stasiun vs Target
            </h2>
            <PrepTimeBarChart stations={analytics.stations} />
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-extrabold text-red-800 flex items-center gap-2 mb-3">
              <Users className="h-5 w-5 text-red-600" />
              Rekomendasi Alur Kerja &amp; Personel
            </h2>
            {!bottlenecks || bottlenecks.bottlenecks.length === 0 ? (
              <p className="text-sm text-brand-muted">
                Seluruh stasiun beroperasi dalam batas kecepatan target.
              </p>
            ) : (
              <div className="space-y-3 max-h-[340px] overflow-y-auto pr-1">
                {bottlenecks.bottlenecks.map((b, idx) => (
                  <div
                    key={`${b.station_id}-${b.hour_bucket}-${idx}`}
                    className="rounded-xl border border-red-200 bg-red-50/70 p-3.5 text-xs"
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

      {/* Hourly Bottleneck Heatmap */}
      {analytics && (
        <section className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-extrabold text-brand-ink">
                Heatmap Kecepatan Masak per Jam Operasional
              </h2>
              <p className="text-xs text-brand-muted">
                Sel merah menandakan lonjakan durasi masak (bottleneck) pada jam sibuk tertentu.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-bold">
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

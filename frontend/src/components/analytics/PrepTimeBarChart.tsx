'use client';

import { StationAnalyticsItem } from '@/types';

export function PrepTimeBarChart({ stations }: { stations: StationAnalyticsItem[] }) {
  const maxVal = Math.max(
    ...stations.map((s) => Math.max(s.avg_prep_minutes, s.target_prep_minutes)),
    15
  );

  return (
    <div className="space-y-4">
      {stations.map((st) => {
        const avgPct = Math.min(100, Math.round((st.avg_prep_minutes / maxVal) * 100));
        const targetPct = Math.min(100, Math.round((st.target_prep_minutes / maxVal) * 100));

        return (
          <div key={st.station_id} className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-brand-ink px-2.5 py-0.5 text-xs font-extrabold text-brand">
                  {st.station_code}
                </span>
                <span className="font-bold text-brand-ink">{st.station_name}</span>
                {st.is_bottleneck && (
                  <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-extrabold text-red-700">
                    BOTTLENECK (+{st.deviation_pct}%)
                  </span>
                )}
              </div>
              <div className="text-xs font-bold text-brand-muted tabular-nums">
                Aktual <span className="text-brand-ink text-sm">{st.avg_prep_minutes} mnt</span> /
                Target {st.target_prep_minutes} mnt · P90 {st.peak_p90_minutes} mnt ({st.total_orders}{' '}
                pesanan)
              </div>
            </div>

            <div className="relative h-7 w-full rounded-xl bg-brand-bg border border-brand-border overflow-hidden">
              <div
                className={`h-full rounded-xl transition-all ${
                  st.is_bottleneck
                    ? 'bg-red-500'
                    : st.deviation_pct > 10
                      ? 'bg-amber-400'
                      : 'bg-brand'
                }`}
                style={{ width: `${Math.max(4, avgPct)}%` }}
              />
              {/* Target Marker Line */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-brand-ink/80"
                style={{ left: `${targetPct}%` }}
                title={`Target ${st.target_prep_minutes} menit`}
              />
            </div>
          </div>
        );
      })}
      <p className="text-xs text-brand-muted">
        Garis vertikal gelap menandakan batas waktu target standar stasiun; batang merah menandakan
        rata-rata melampaui ambang bottleneck (&gt;125% target).
      </p>
    </div>
  );
}

'use client';

import { HourlyPrepMetric, StationAnalyticsItem } from '@/types';

export function BottleneckHeatmap({
  stations,
  hourly,
}: {
  stations: StationAnalyticsItem[];
  hourly: HourlyPrepMetric[];
}) {
  const hours = Array.from(new Set(hourly.map((h) => h.hour_bucket))).sort((a, b) => a - b);

  if (hours.length === 0) {
    return (
      <p className="text-base text-brand-muted">
        Belum ada data jam operasional. Selesaikan pesanan ke status Ready untuk merekam kecepatan
        masak.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-separate border-spacing-1.5 text-center text-sm">
        <thead>
          <tr>
            <th className="text-left px-2 py-1 font-extrabold text-brand-muted">Stasiun</th>
            {hours.map((h) => (
              <th key={h} className="px-2 py-1 font-extrabold text-brand-ink tabular-nums">
                {String(h).padStart(2, '0')}:00
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stations.map((st) => (
            <tr key={st.station_id}>
              <td className="text-left px-2 py-2 font-extrabold text-brand-ink whitespace-nowrap">
                {st.station_code}
              </td>
              {hours.map((h) => {
                const cell = hourly.find(
                  (m) => m.station_id === st.station_id && m.hour_bucket === h
                );
                if (!cell) {
                  return (
                    <td
                      key={h}
                      className="rounded-lg bg-slate-100 px-2 py-2 text-slate-400 font-medium"
                    >
                      -
                    </td>
                  );
                }

                const cellColor = cell.is_bottleneck
                  ? 'bg-red-600 text-white shadow-sm'
                  : cell.deviation_pct > 10
                    ? 'bg-amber-200 text-amber-950'
                    : 'bg-brand/35 text-brand-ink';

                return (
                  <td
                    key={h}
                    className={`rounded-lg px-2 py-2 font-extrabold tabular-nums ${cellColor}`}
                    title={`${st.station_name} @ ${cell.hour_label}: ${cell.avg_prep_minutes} mnt (${cell.completed_orders_count} pesanan)`}
                  >
                    <div>{cell.avg_prep_minutes}m</div>
                    <div className="text-[11px] opacity-80">{cell.completed_orders_count} ord</div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

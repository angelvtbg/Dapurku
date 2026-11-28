import { RowDataPacket } from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';
import { executeSql, queryRows, toMysqlDate } from '../config/db';
import { env } from '../config/env';
import { realtimeService } from './realtime.service';

export function isDurationBottleneck(
  avgPrepSeconds: number,
  targetPrepMinutes: number,
  thresholdPct: number = env.bottleneckThresholdPct
): boolean {
  const targetSeconds = Math.max(60, targetPrepMinutes * 60);
  const limitSeconds = targetSeconds * (thresholdPct / 100);
  return avgPrepSeconds > limitSeconds;
}

export function calculatePercentile(sortedValues: number[], percentile: number): number {
  if (sortedValues.length === 0) return 0;
  const idx = Math.min(
    sortedValues.length - 1,
    Math.max(0, Math.ceil((percentile / 100) * sortedValues.length) - 1)
  );
  return Math.round(sortedValues[idx]);
}

/**
 * Recomputes hourly station_prep_metrics when an order transitions to READY.
 */
export async function recordStationPrepCompletion(
  stationIds: string[],
  prepSeconds: number,
  completedAt: Date = new Date()
) {
  const uniqueStations = Array.from(new Set(stationIds.filter(Boolean)));
  if (uniqueStations.length === 0 || prepSeconds <= 0) return;

  const metricDate = toMysqlDate(completedAt);
  const hourBucket = completedAt.getHours();

  for (const stationId of uniqueStations) {
    const stations = await queryRows<RowDataPacket>(
      `SELECT id, code, name, target_prep_minutes, bottleneck_threshold_pct
       FROM kitchen_stations WHERE id = ?`,
      [stationId]
    );
    if (stations.length === 0) continue;
    const station = stations[0];

    const existing = await queryRows<RowDataPacket>(
      `SELECT id, completed_orders_count, avg_prep_seconds, p90_prep_seconds
       FROM station_prep_metrics
       WHERE station_id = ? AND metric_date = ? AND hour_bucket = ?`,
      [stationId, metricDate, hourBucket]
    );

    let newCount = 1;
    let newAvg = Math.round(prepSeconds);
    let newP90 = Math.round(prepSeconds);

    if (existing.length > 0) {
      const row = existing[0];
      newCount = Number(row.completed_orders_count) + 1;
      newAvg = Math.round(
        (Number(row.avg_prep_seconds) * Number(row.completed_orders_count) + prepSeconds) / newCount
      );
      newP90 = Math.max(Number(row.p90_prep_seconds), Math.round(prepSeconds));

      const bottleneck = isDurationBottleneck(
        newAvg,
        Number(station.target_prep_minutes),
        Number(station.bottleneck_threshold_pct)
      );

      await executeSql(
        `UPDATE station_prep_metrics
         SET completed_orders_count = ?, avg_prep_seconds = ?, p90_prep_seconds = ?, is_bottleneck = ?
         WHERE id = ?`,
        [newCount, newAvg, newP90, bottleneck ? 1 : 0, row.id]
      );

      if (bottleneck) {
        realtimeService.broadcast('analytics.bottleneck_detected', {
          station_id: station.id,
          station_code: station.code,
          station_name: station.name,
          hour_bucket: hourBucket,
          avg_prep_minutes: Number((newAvg / 60).toFixed(1)),
          target_prep_minutes: Number(station.target_prep_minutes),
        });
      }
    } else {
      const bottleneck = isDurationBottleneck(
        newAvg,
        Number(station.target_prep_minutes),
        Number(station.bottleneck_threshold_pct)
      );

      await executeSql(
        `INSERT INTO station_prep_metrics
          (id, station_id, metric_date, hour_bucket, completed_orders_count, avg_prep_seconds, p90_prep_seconds, is_bottleneck)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [uuidv4(), stationId, metricDate, hourBucket, newCount, newAvg, newP90, bottleneck ? 1 : 0]
      );

      if (bottleneck) {
        realtimeService.broadcast('analytics.bottleneck_detected', {
          station_id: station.id,
          station_code: station.code,
          station_name: station.name,
          hour_bucket: hourBucket,
          avg_prep_minutes: Number((newAvg / 60).toFixed(1)),
          target_prep_minutes: Number(station.target_prep_minutes),
        });
      }
    }
  }
}

export async function getPrepTimeAnalytics(days = 7) {
  const stationRows = await queryRows<RowDataPacket>(
    `SELECT
        ks.id AS station_id,
        ks.code AS station_code,
        ks.name AS station_name,
        ks.target_prep_minutes,
        ks.bottleneck_threshold_pct,
        COALESCE(SUM(spm.completed_orders_count), 0) AS total_orders,
        COALESCE(
          ROUND(SUM(spm.avg_prep_seconds * spm.completed_orders_count) / NULLIF(SUM(spm.completed_orders_count), 0)),
          0
        ) AS weighted_avg_seconds,
        COALESCE(MAX(spm.p90_prep_seconds), 0) AS peak_p90_seconds,
        COALESCE(SUM(spm.is_bottleneck), 0) AS bottleneck_hours
     FROM kitchen_stations ks
     LEFT JOIN station_prep_metrics spm
       ON spm.station_id = ks.id
       AND spm.metric_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
     WHERE ks.active = 1
     GROUP BY ks.id, ks.code, ks.name, ks.target_prep_minutes, ks.bottleneck_threshold_pct
     ORDER BY weighted_avg_seconds DESC`,
    [days]
  );

  const hourlyRows = await queryRows<RowDataPacket>(
    `SELECT
        spm.station_id,
        ks.code AS station_code,
        ks.name AS station_name,
        ks.target_prep_minutes,
        ks.bottleneck_threshold_pct,
        spm.hour_bucket,
        SUM(spm.completed_orders_count) AS completed_orders_count,
        ROUND(SUM(spm.avg_prep_seconds * spm.completed_orders_count) / NULLIF(SUM(spm.completed_orders_count), 0)) AS avg_prep_seconds,
        MAX(spm.p90_prep_seconds) AS p90_prep_seconds,
        MAX(spm.is_bottleneck) AS is_bottleneck
     FROM station_prep_metrics spm
     JOIN kitchen_stations ks ON ks.id = spm.station_id
     WHERE spm.metric_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
     GROUP BY spm.station_id, ks.code, ks.name, ks.target_prep_minutes, ks.bottleneck_threshold_pct, spm.hour_bucket
     ORDER BY spm.hour_bucket ASC, ks.code ASC`,
    [days]
  );

  const stations = stationRows.map((row) => {
    const avgSec = Number(row.weighted_avg_seconds || 0);
    const targetMin = Number(row.target_prep_minutes || 10);
    const avgMin = Number((avgSec / 60).toFixed(1));
    const deviationPct = targetMin > 0 ? Math.round(((avgMin - targetMin) / targetMin) * 100) : 0;
    const isBottleneck =
      Number(row.total_orders) > 0 &&
      isDurationBottleneck(avgSec, targetMin, Number(row.bottleneck_threshold_pct));

    return {
      station_id: row.station_id,
      station_code: row.station_code,
      station_name: row.station_name,
      target_prep_minutes: targetMin,
      bottleneck_threshold_pct: Number(row.bottleneck_threshold_pct),
      total_orders: Number(row.total_orders),
      avg_prep_seconds: avgSec,
      avg_prep_minutes: avgMin,
      peak_p90_minutes: Number((Number(row.peak_p90_seconds || 0) / 60).toFixed(1)),
      deviation_pct: deviationPct,
      bottleneck_hours: Number(row.bottleneck_hours || 0),
      is_bottleneck: isBottleneck,
    };
  });

  const hourly = hourlyRows.map((row) => {
    const avgSec = Number(row.avg_prep_seconds || 0);
    const targetMin = Number(row.target_prep_minutes || 10);
    const avgMin = Number((avgSec / 60).toFixed(1));
    const deviationPct = targetMin > 0 ? Math.round(((avgMin - targetMin) / targetMin) * 100) : 0;
    return {
      station_id: row.station_id,
      station_code: row.station_code,
      station_name: row.station_name,
      hour_bucket: Number(row.hour_bucket),
      hour_label: `${String(row.hour_bucket).padStart(2, '0')}:00`,
      completed_orders_count: Number(row.completed_orders_count),
      avg_prep_seconds: avgSec,
      avg_prep_minutes: avgMin,
      p90_prep_minutes: Number((Number(row.p90_prep_seconds || 0) / 60).toFixed(1)),
      target_prep_minutes: targetMin,
      deviation_pct: deviationPct,
      is_bottleneck: Boolean(row.is_bottleneck) || isDurationBottleneck(avgSec, targetMin, Number(row.bottleneck_threshold_pct)),
    };
  });

  const totalCompleted = stations.reduce((s, st) => s + st.total_orders, 0);
  const overallAvgMinutes =
    totalCompleted > 0
      ? Number(
          (
            stations.reduce((s, st) => s + st.avg_prep_minutes * st.total_orders, 0) / totalCompleted
          ).toFixed(1)
        )
      : 0;

  return {
    period_days: days,
    summary: {
      total_completed_orders: totalCompleted,
      overall_avg_prep_minutes: overallAvgMinutes,
      active_bottleneck_stations: stations.filter((s) => s.is_bottleneck || s.bottleneck_hours > 0).length,
    },
    stations,
    hourly,
  };
}

export async function getActiveBottlenecks(days = 7) {
  const analytics = await getPrepTimeAnalytics(days);

  const bottleneckSlots = analytics.hourly
    .filter((h) => h.is_bottleneck)
    .sort((a, b) => b.deviation_pct - a.deviation_pct)
    .map((h) => ({
      station_id: h.station_id,
      station_code: h.station_code,
      station_name: h.station_name,
      hour_bucket: h.hour_bucket,
      hour_label: h.hour_label,
      avg_prep_minutes: h.avg_prep_minutes,
      target_prep_minutes: h.target_prep_minutes,
      deviation_pct: h.deviation_pct,
      completed_orders_count: h.completed_orders_count,
      recommendation:
        h.deviation_pct >= 40
          ? `Tambah 1 personel bantu di stasiun ${h.station_name} pada jam ${h.hour_label} dan lakukan pre-prep bahan.`
          : `Evaluasi alur kerja stasiun ${h.station_name} pada jam ${h.hour_label} atau kalibrasi buffer menu +2 menit.`,
    }));

  const summaryBanner =
    bottleneckSlots.length > 0
      ? `Stasiun ${bottleneckSlots[0].station_code} avg ${bottleneckSlots[0].avg_prep_minutes} mnt (+${bottleneckSlots[0].deviation_pct}% jam ${bottleneckSlots[0].hour_label})`
      : null;

  return {
    summary_banner: summaryBanner,
    count: bottleneckSlots.length,
    bottlenecks: bottleneckSlots,
    stations_summary: analytics.stations,
  };
}

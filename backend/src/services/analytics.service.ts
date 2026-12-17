import { RowDataPacket } from 'mysql2/promise';
import { v4 as uuidv4 } from 'uuid';
import { executeSql, queryRows, toMysqlDate } from '../config/db';
import { env } from '../config/env';
import { realtimeService } from './realtime.service';
import { getBottleneckThresholdPct } from './settings.service';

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
 * Updates station_prep_metrics and emits real-time bottleneck alert when an order transitions to READY.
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

/**
 * Computes Prep-Time & Bottleneck Analytics strictly from real order history
 * (orders in READY or COMPLETED status with recorded ready_at timestamps),
 * broken down by Kitchen Station, Hour Bucket, and Menu.
 */
export async function getPrepTimeAnalytics(days = 7) {
  const [globalThresholdPct, stationRows, rawOrderStationRows, rawOrderMenuRows] = await Promise.all([
    getBottleneckThresholdPct(),
    queryRows<RowDataPacket>(
      `SELECT id, code, name, target_prep_minutes, bottleneck_threshold_pct
       FROM kitchen_stations
       WHERE active = 1
       ORDER BY code ASC`
    ),
    // Distinct (order_id, station_id) so multi-item orders at the same station count once per order
    queryRows<RowDataPacket>(
      `SELECT DISTINCT
          o.id AS order_id,
          oi.station_id,
          HOUR(o.ready_at) AS hour_bucket,
          GREATEST(1, TIMESTAMPDIFF(SECOND, COALESCE(o.started_cooking_at, o.created_at), o.ready_at)) AS prep_seconds
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status IN ('READY', 'COMPLETED')
         AND o.ready_at IS NOT NULL
         AND o.ready_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
      [days]
    ),
    // Per-menu actual prep durations from real completed/ready orders
    queryRows<RowDataPacket>(
      `SELECT
          m.id AS menu_id,
          m.code AS menu_code,
          m.name AS menu_name,
          m.station_id,
          ks.code AS station_code,
          ks.name AS station_name,
          m.standard_duration_minutes,
          m.prep_buffer_minutes,
          oi.quantity,
          o.id AS order_id,
          GREATEST(1, TIMESTAMPDIFF(SECOND, COALESCE(o.started_cooking_at, o.created_at), o.ready_at)) AS prep_seconds
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       JOIN menus m ON m.id = oi.menu_id
       JOIN kitchen_stations ks ON ks.id = m.station_id
       WHERE o.status IN ('READY', 'COMPLETED')
         AND o.ready_at IS NOT NULL
         AND m.deleted_at IS NULL
         AND o.ready_at >= DATE_SUB(NOW(), INTERVAL ? DAY)`,
      [days]
    ),
  ]);

  // Group real prep_seconds by station and by (station, hour)
  const durationsByStation = new Map<string, number[]>();
  const durationsByStationHour = new Map<string, number[]>();
  const uniqueOrderDurations = new Map<string, number>();

  for (const row of rawOrderStationRows) {
    const orderId = String(row.order_id);
    const stationId = String(row.station_id);
    const hourBucket = Number(row.hour_bucket);
    const prepSec = Number(row.prep_seconds);

    if (!uniqueOrderDurations.has(orderId)) {
      uniqueOrderDurations.set(orderId, prepSec);
    }

    const stList = durationsByStation.get(stationId) || [];
    stList.push(prepSec);
    durationsByStation.set(stationId, stList);

    const key = `${stationId}__${hourBucket}`;
    const hrList = durationsByStationHour.get(key) || [];
    hrList.push(prepSec);
    durationsByStationHour.set(key, hrList);
  }

  const stations = stationRows
    .map((row) => {
      const stationId = String(row.id);
      const targetMin = Number(row.target_prep_minutes || 10);
      const thresholdPct = globalThresholdPct;
      const list = (durationsByStation.get(stationId) || []).slice().sort((a, b) => a - b);

      const totalOrders = list.length;
      const avgSec =
        totalOrders > 0 ? Math.round(list.reduce((sum, v) => sum + v, 0) / totalOrders) : 0;
      const p90Sec = calculatePercentile(list, 90);
      const avgMin = Number((avgSec / 60).toFixed(1));
      const deviationPct =
        totalOrders > 0 && targetMin > 0
          ? Math.round(((avgMin - targetMin) / targetMin) * 100)
          : 0;
      const isBottleneck =
        totalOrders > 0 && isDurationBottleneck(avgSec, targetMin, thresholdPct);

      // Count how many hour buckets for this station exceeded threshold
      let bottleneckHours = 0;
      for (const [key, hrList] of durationsByStationHour.entries()) {
        if (!key.startsWith(`${stationId}__`)) continue;
        const hrAvg = Math.round(hrList.reduce((s, v) => s + v, 0) / hrList.length);
        if (isDurationBottleneck(hrAvg, targetMin, thresholdPct)) {
          bottleneckHours++;
        }
      }

      return {
        station_id: stationId,
        station_code: String(row.code),
        station_name: String(row.name),
        target_prep_minutes: targetMin,
        bottleneck_threshold_pct: thresholdPct,
        total_orders: totalOrders,
        avg_prep_seconds: avgSec,
        avg_prep_minutes: avgMin,
        peak_p90_minutes: Number((p90Sec / 60).toFixed(1)),
        deviation_pct: deviationPct,
        bottleneck_hours: bottleneckHours,
        is_bottleneck: isBottleneck,
      };
    })
    .sort((a, b) => b.avg_prep_seconds - a.avg_prep_seconds);

  const stationMetaMap = new Map(stations.map((s) => [s.station_id, s]));

  const hourly: {
    station_id: string;
    station_code: string;
    station_name: string;
    hour_bucket: number;
    hour_label: string;
    completed_orders_count: number;
    avg_prep_seconds: number;
    avg_prep_minutes: number;
    p90_prep_minutes: number;
    target_prep_minutes: number;
    deviation_pct: number;
    is_bottleneck: boolean;
  }[] = [];

  for (const [key, listRaw] of durationsByStationHour.entries()) {
    const [stationId, hourStr] = key.split('__');
    const st = stationMetaMap.get(stationId);
    if (!st) continue;

    const hourBucket = Number(hourStr);
    const sorted = listRaw.slice().sort((a, b) => a - b);
    const avgSec = Math.round(sorted.reduce((s, v) => s + v, 0) / sorted.length);
    const p90Sec = calculatePercentile(sorted, 90);
    const avgMin = Number((avgSec / 60).toFixed(1));
    const deviationPct =
      st.target_prep_minutes > 0
        ? Math.round(((avgMin - st.target_prep_minutes) / st.target_prep_minutes) * 100)
        : 0;
    const isBottleneck = isDurationBottleneck(
      avgSec,
      st.target_prep_minutes,
      st.bottleneck_threshold_pct
    );

    hourly.push({
      station_id: stationId,
      station_code: st.station_code,
      station_name: st.station_name,
      hour_bucket: hourBucket,
      hour_label: `${String(hourBucket).padStart(2, '0')}:00`,
      completed_orders_count: sorted.length,
      avg_prep_seconds: avgSec,
      avg_prep_minutes: avgMin,
      p90_prep_minutes: Number((p90Sec / 60).toFixed(1)),
      target_prep_minutes: st.target_prep_minutes,
      deviation_pct: deviationPct,
      is_bottleneck: isBottleneck,
    });
  }

  hourly.sort((a, b) => a.hour_bucket - b.hour_bucket || a.station_code.localeCompare(b.station_code));

  // Per-menu aggregation from real order history
  const menuAgg = new Map<
    string,
    {
      menu_id: string;
      menu_code: string;
      menu_name: string;
      station_id: string;
      station_code: string;
      station_name: string;
      standard_duration_minutes: number;
      prep_buffer_minutes: number;
      total_portions: number;
      order_ids: Set<string>;
      durations: number[];
    }
  >();

  for (const row of rawOrderMenuRows) {
    const menuId = String(row.menu_id);
    let entry = menuAgg.get(menuId);
    if (!entry) {
      entry = {
        menu_id: menuId,
        menu_code: String(row.menu_code),
        menu_name: String(row.menu_name),
        station_id: String(row.station_id),
        station_code: String(row.station_code),
        station_name: String(row.station_name),
        standard_duration_minutes: Number(row.standard_duration_minutes),
        prep_buffer_minutes: Number(row.prep_buffer_minutes),
        total_portions: 0,
        order_ids: new Set(),
        durations: [],
      };
      menuAgg.set(menuId, entry);
    }
    entry.total_portions += Number(row.quantity || 1);
    entry.order_ids.add(String(row.order_id));
    entry.durations.push(Number(row.prep_seconds));
  }

  const menus = Array.from(menuAgg.values())
    .map((m) => {
      const sorted = m.durations.slice().sort((a, b) => a - b);
      const avgSec = Math.round(sorted.reduce((s, v) => s + v, 0) / sorted.length);
      const avgMin = Number((avgSec / 60).toFixed(1));
      const targetMin = m.standard_duration_minutes + m.prep_buffer_minutes;
      const deviationPct =
        targetMin > 0 ? Math.round(((avgMin - targetMin) / targetMin) * 100) : 0;
      const isSlow = isDurationBottleneck(avgSec, targetMin, globalThresholdPct);

      return {
        menu_id: m.menu_id,
        menu_code: m.menu_code,
        menu_name: m.menu_name,
        station_id: m.station_id,
        station_code: m.station_code,
        station_name: m.station_name,
        standard_duration_minutes: m.standard_duration_minutes,
        prep_buffer_minutes: m.prep_buffer_minutes,
        target_total_minutes: targetMin,
        completed_orders_count: m.order_ids.size,
        total_portions: m.total_portions,
        avg_prep_minutes: avgMin,
        deviation_pct: deviationPct,
        is_bottleneck: isSlow,
      };
    })
    .sort((a, b) => b.deviation_pct - a.deviation_pct || b.total_portions - a.total_portions);

  const totalUniqueOrders = uniqueOrderDurations.size;
  const overallAvgMinutes =
    totalUniqueOrders > 0
      ? Number(
          (
            Array.from(uniqueOrderDurations.values()).reduce((s, v) => s + v, 0) /
            totalUniqueOrders /
            60
          ).toFixed(1)
        )
      : 0;

  return {
    period_days: days,
    summary: {
      total_completed_orders: totalUniqueOrders,
      overall_avg_prep_minutes: overallAvgMinutes,
      active_bottleneck_stations: stations.filter((s) => s.is_bottleneck || s.bottleneck_hours > 0)
        .length,
      bottleneck_threshold_pct: globalThresholdPct,
    },
    stations,
    hourly,
    menus,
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

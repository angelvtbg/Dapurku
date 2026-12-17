import { RowDataPacket } from 'mysql2/promise';
import { queryRows } from '../config/db';
import { env } from '../config/env';

let schedulerReloadHook: ((intervalMs: number) => void) | null = null;

export function registerSchedulerReloadHook(fn: (intervalMs: number) => void) {
  schedulerReloadHook = fn;
}

export function triggerSchedulerReload(intervalSec: number) {
  if (schedulerReloadHook) {
    const clampedSec = Math.max(5, Math.min(300, Math.round(intervalSec)));
    schedulerReloadHook(clampedSec * 1000);
  }
}

export async function getSettingsMap(): Promise<Record<string, string>> {
  const rows = await queryRows<RowDataPacket>(`SELECT key_name, value_text FROM kitchen_settings`);
  const settings: Record<string, string> = {};
  for (const r of rows) {
    settings[String(r.key_name)] = String(r.value_text);
  }
  return settings;
}

export async function getBottleneckThresholdPct(): Promise<number> {
  const rows = await queryRows<RowDataPacket>(
    `SELECT value_text FROM kitchen_settings WHERE key_name = 'bottleneck_threshold_pct' LIMIT 1`
  );
  const val = Number(rows[0]?.value_text);
  return Number.isFinite(val) && val >= 100 ? val : env.bottleneckThresholdPct;
}

export async function getSchedulerIntervalMs(): Promise<number> {
  const rows = await queryRows<RowDataPacket>(
    `SELECT value_text FROM kitchen_settings WHERE key_name = 'scheduler_interval_sec' LIMIT 1`
  );
  const val = Number(rows[0]?.value_text);
  if (Number.isFinite(val) && val >= 5 && val <= 300) {
    return Math.round(val) * 1000;
  }
  return env.schedulerIntervalMs;
}

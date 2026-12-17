'use client';

import { formatClock, formatCountdownMMSS } from '@/lib/format';
import { Order } from '@/types';

/**
 * Glanceable Kiosk / Kitchen Display Mode (TV) Order Tile:
 * - Zero touch buttons / clutter
 * - Extra-large high-contrast typography readable from 2-4 meters
 */
export function KioskOrderTile({
  order,
  nowMs,
  darkTheme = true,
}: {
  order: Order;
  nowMs: number;
  darkTheme?: boolean;
}) {
  const startMs = new Date(order.start_at).getTime();
  const cookStartMs = new Date(order.started_cooking_at || order.created_at).getTime();
  const cookEndMs = cookStartMs + order.total_duration_minutes * 60_000;

  let countdownLabel = '';
  let badgeClass = '';

  if (order.status === 'QUEUE') {
    const diff = Math.round((startMs - nowMs) / 1000);
    if (diff <= 0) {
      countdownLabel = `TERLAMBAT ${formatCountdownMMSS(diff)}`;
      badgeClass = 'bg-red-600 text-white';
    } else if (diff <= 180) {
      countdownLabel = `MULAI ${formatCountdownMMSS(diff)}`;
      badgeClass = 'bg-amber-500 text-black';
    } else {
      countdownLabel = `MULAI ${formatCountdownMMSS(diff)}`;
      badgeClass = 'bg-brand text-brand-ink';
    }
  } else if (order.status === 'COOKING') {
    const rem = Math.round((cookEndMs - nowMs) / 1000);
    if (rem < 0) {
      countdownLabel = `LEWAT ${formatCountdownMMSS(rem)}`;
      badgeClass = 'bg-red-600 text-white';
    } else {
      countdownLabel = `SISA ${formatCountdownMMSS(rem)}`;
      badgeClass = 'bg-amber-400 text-black';
    }
  } else if (order.status === 'READY') {
    countdownLabel = 'SIAP DIANTAR';
    badgeClass = 'bg-lime-500 text-black';
  } else {
    countdownLabel = 'DIJEDA';
    badgeClass = 'bg-slate-500 text-white';
  }

  const isUrgent =
    (order.status === 'QUEUE' && startMs <= nowMs) ||
    (order.status === 'COOKING' && cookEndMs < nowMs);

  const cardSurface = darkTheme
    ? isUrgent
      ? 'bg-red-950/70 border-red-500 text-white'
      : 'bg-brand-kioskCard border-teal-800/80 text-white'
    : isUrgent
      ? 'bg-red-50 border-red-600 text-brand-ink'
      : 'bg-white border-brand-border text-brand-ink';

  return (
    <article className={`rounded-2xl border-2 p-5 shadow-lg ${cardSurface}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-4xl font-black tracking-tight leading-none">
            {order.customer_label}
          </h3>
          <p
            className={`mt-1.5 text-base font-bold ${
              darkTheme ? 'text-teal-200/80' : 'text-brand-muted'
            }`}
          >
            Tiba {formatClock(order.arrival_estimate)} · {order.source === 'WALK_IN' ? 'WALK-IN' : 'RESERVASI'}
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-1.5">
          {order.stations.map((st) => (
            <span
              key={st}
              className={`rounded-lg px-3 py-1 text-base font-black tracking-wider ${
                darkTheme ? 'bg-brand text-brand-ink' : 'bg-brand-ink text-brand'
              }`}
            >
              {st}
            </span>
          ))}
        </div>
      </div>

      {/* Giant Glanceable Countdown */}
      <div className={`mt-4 rounded-xl px-4 py-2.5 text-center text-3xl font-black tabular-nums ${badgeClass}`}>
        {countdownLabel}
      </div>

      {/* Pause note if paused */}
      {order.status === 'PAUSED' && order.pause_reason && (
        <p className="mt-2.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-base font-bold text-amber-200">
          Jeda: {order.pause_reason}
        </p>
      )}

      {/* Large Items List */}
      <ul
        className={`mt-4 space-y-2.5 border-t pt-3.5 ${
          darkTheme ? 'border-white/15' : 'border-brand-border'
        }`}
      >
        {order.items.map((item) => (
          <li key={item.id} className="text-2xl font-bold leading-snug">
            <div className="flex items-baseline gap-2.5">
              <span
                className={`inline-block min-w-[40px] rounded-md px-2 py-0.5 text-center text-xl font-black ${
                  darkTheme ? 'bg-white/15 text-brand' : 'bg-brand/30 text-brand-ink'
                }`}
              >
                {item.quantity}x
              </span>
              <span>{item.menu_name}</span>
            </div>
            {item.excluded_ingredient_names && item.excluded_ingredient_names.length > 0 ? (
              <div className="ml-12 mt-1.5 flex flex-wrap gap-1.5">
                {item.excluded_ingredient_names.map((name) => (
                  <span
                    key={name}
                    className={`inline-flex items-center rounded-lg px-2.5 py-0.5 text-base font-black ${
                      darkTheme
                        ? 'bg-amber-400/20 text-amber-300 border border-amber-400/50'
                        : 'bg-red-100 text-red-800 border border-red-300'
                    }`}
                  >
                    ✕ TANPA {name.toUpperCase()}
                  </span>
                ))}
              </div>
            ) : (
              item.notes && (
                <p
                  className={`ml-12 mt-0.5 text-lg font-extrabold ${
                    darkTheme ? 'text-amber-300' : 'text-red-700'
                  }`}
                >
                  ★ {item.notes}
                </p>
              )
            )}
          </li>
        ))}
      </ul>
    </article>
  );
}

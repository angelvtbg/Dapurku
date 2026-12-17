'use client';

import { Clock } from 'lucide-react';
import { formatCountdownMMSS } from '@/lib/format';
import { Order } from '@/types';

export function CountdownBadge({
  order,
  nowMs,
  large = false,
}: {
  order: Order;
  nowMs: number;
  large?: boolean;
}) {
  if (order.status === 'READY') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg bg-lime-600/15 font-extrabold text-lime-700 ${
          large ? 'px-3.5 py-1.5 text-2xl' : 'px-2.5 py-1 text-sm'
        }`}
      >
        SIAP DIANTAR
      </span>
    );
  }

  if (order.status === 'PAUSED') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-lg bg-slate-200 font-extrabold text-slate-700 ${
          large ? 'px-3.5 py-1.5 text-2xl' : 'px-2.5 py-1 text-sm'
        }`}
      >
        DIJEDA
      </span>
    );
  }

  if (order.status === 'COOKING') {
    const startMs = new Date(order.started_cooking_at || order.created_at).getTime();
    const targetEndMs = startMs + order.total_duration_minutes * 60_000;
    const remainingSec = Math.round((targetEndMs - nowMs) / 1000);
    const late = remainingSec < 0;

    return (
      <span
        className={`tabular-nums inline-flex items-center gap-1.5 rounded-lg font-extrabold ${
          late
            ? 'bg-red-600 text-white'
            : 'bg-amber-500/20 text-amber-900 border border-amber-400/50'
        } ${large ? 'px-4 py-1.5 text-3xl' : 'px-2.5 py-1 text-base'}`}
      >
        <Clock className={large ? 'h-5 w-5' : 'h-3.5 w-3.5'} />
        <span>{late ? `LEWAT ${formatCountdownMMSS(remainingSec)}` : `SISA ${formatCountdownMMSS(remainingSec)}`}</span>
      </span>
    );
  }

  // QUEUE status: countdown until ideal start_at
  const startMs = new Date(order.start_at).getTime();
  const diffSec = Math.round((startMs - nowMs) / 1000);
  const overdue = diffSec <= 0;
  const near = diffSec > 0 && diffSec <= 180;

  return (
    <span
      className={`tabular-nums inline-flex items-center gap-1.5 rounded-lg font-extrabold ${
        overdue
          ? 'bg-red-600 text-white'
          : near
            ? 'bg-amber-500 text-white'
            : 'bg-brand/30 text-brand-ink'
      } ${large ? 'px-4 py-1.5 text-3xl' : 'px-2.5 py-1 text-base'}`}
    >
      <Clock className={large ? 'h-5 w-5' : 'h-3.5 w-3.5'} />
      <span>
        {overdue
          ? `MULAI SEKARANG (${formatCountdownMMSS(diffSec)})`
          : `MULAI DLM ${formatCountdownMMSS(diffSec)}`}
      </span>
    </span>
  );
}

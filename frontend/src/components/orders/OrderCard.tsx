'use client';

import { CheckCircle2, Flame, PauseCircle, PlayCircle, XCircle } from 'lucide-react';
import { formatClock } from '@/lib/format';
import { Order } from '@/types';
import { CountdownBadge } from './CountdownBadge';

interface OrderCardProps {
  order: Order;
  nowMs: number;
  busy?: boolean;
  onStartCooking: (id: string) => void;
  onMarkReady: (id: string) => void;
  onComplete: (id: string) => void;
  onPauseClick: (order: Order) => void;
  onResume: (id: string) => void;
  onCancelClick: (order: Order) => void;
}

export function OrderCard({
  order,
  nowMs,
  busy = false,
  onStartCooking,
  onMarkReady,
  onComplete,
  onPauseClick,
  onResume,
  onCancelClick,
}: OrderCardProps) {
  const startMs = new Date(order.start_at).getTime();
  const isOverdueQueue = order.status === 'QUEUE' && startMs <= nowMs;

  const borderAccent =
    isOverdueQueue
      ? 'border-red-500 ring-2 ring-red-200'
      : order.status === 'COOKING'
        ? 'border-amber-400'
        : order.status === 'READY'
          ? 'border-lime-500'
          : order.status === 'PAUSED'
            ? 'border-slate-300 bg-slate-50/90'
            : 'border-brand-border';

  return (
    <article
      className={`rounded-2xl border-2 bg-white p-4 shadow-sm transition-all ${borderAccent}`}
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-xl font-extrabold text-brand-ink">{order.customer_label}</h3>
            <span className="rounded-md bg-brand-bg px-2 py-0.5 text-xs font-bold uppercase tracking-wide text-brand-muted border border-brand-border">
              {order.source === 'WALK_IN' ? 'Walk-In' : order.source === 'MANUAL' ? 'Manual' : 'Reservasi'}
            </span>
          </div>
          <p className="mt-0.5 text-sm font-medium text-brand-muted">
            Tiba {formatClock(order.arrival_estimate)} · Mulai {formatClock(order.start_at)} · Est.{' '}
            {order.total_duration_minutes} mnt
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-1">
          {order.stations.map((st) => (
            <span
              key={st}
              className="rounded-lg bg-brand-ink px-2 py-0.5 text-xs font-extrabold tracking-wider text-brand"
            >
              {st}
            </span>
          ))}
        </div>
      </div>

      {/* Countdown */}
      <div className="mt-3">
        <CountdownBadge order={order} nowMs={nowMs} />
      </div>

      {/* Pause Reason */}
      {order.status === 'PAUSED' && order.pause_reason && (
        <div className="mt-2.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-950">
          Alasan Jeda: {order.pause_reason}
        </div>
      )}

      {/* Items */}
      <ul className="mt-3 space-y-2 border-t border-brand-border pt-3">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-start justify-between gap-2 text-base">
            <div>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-brand/30 text-sm font-extrabold text-brand-ink mr-2">
                {item.quantity}x
              </span>
              <span className="font-bold text-brand-ink">{item.menu_name}</span>
              {item.excluded_ingredient_names && item.excluded_ingredient_names.length > 0 ? (
                <div className="ml-8 mt-1 flex flex-wrap gap-1">
                  {item.excluded_ingredient_names.map((name) => (
                    <span
                      key={name}
                      className="inline-flex items-center rounded-md bg-red-100 px-2 py-0.5 text-xs font-extrabold text-red-800 border border-red-200"
                    >
                      ✕ Tanpa {name}
                    </span>
                  ))}
                </div>
              ) : (
                item.notes && (
                  <p className="ml-8 text-sm font-semibold text-red-700">Catatan: {item.notes}</p>
                )
              )}
            </div>
            <span className="shrink-0 text-sm font-bold text-brand-muted">
              {item.station_code}
            </span>
          </li>
        ))}
      </ul>

      {/* Large One-Touch Actions (min 48px height for Tablet Control) */}
      <div className="mt-4 flex flex-wrap gap-2">
        {order.status === 'QUEUE' && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => onStartCooking(order.id)}
              className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-brand px-4 text-base font-extrabold text-brand-ink shadow-sm hover:bg-brand-dark hover:text-white active:scale-[0.98] disabled:opacity-50"
            >
              <Flame className="h-5 w-5" />
              Mulai Masak
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onPauseClick(order)}
              className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border-2 border-brand-border bg-white px-3.5 text-base font-bold text-brand-ink hover:bg-slate-100 disabled:opacity-50"
              title="Jeda pesanan"
            >
              <PauseCircle className="h-5 w-5" />
              Jeda
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onCancelClick(order)}
              className="flex min-h-[50px] items-center justify-center rounded-xl border-2 border-red-200 bg-red-50 px-3 text-red-700 hover:bg-red-100 disabled:opacity-50"
              title="Batalkan pesanan"
            >
              <XCircle className="h-5 w-5" />
            </button>
          </>
        )}

        {order.status === 'COOKING' && (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => onMarkReady(order.id)}
              className="flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-xl bg-lime-600 px-4 text-base font-extrabold text-white shadow-sm hover:bg-lime-700 active:scale-[0.98] disabled:opacity-50"
            >
              <CheckCircle2 className="h-5 w-5" />
              Siap Saji
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onPauseClick(order)}
              className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl border-2 border-brand-border bg-white px-3.5 text-base font-bold text-brand-ink hover:bg-slate-100 disabled:opacity-50"
            >
              <PauseCircle className="h-5 w-5" />
              Jeda
            </button>
          </>
        )}

        {order.status === 'READY' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onComplete(order.id)}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-brand-ink px-4 text-base font-extrabold text-brand shadow-sm hover:opacity-90 active:scale-[0.98] disabled:opacity-50"
          >
            <CheckCircle2 className="h-5 w-5" />
            Selesai Diantar
          </button>
        )}

        {order.status === 'PAUSED' && (
          <button
            type="button"
            disabled={busy}
            onClick={() => onResume(order.id)}
            className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-base font-extrabold text-white shadow-sm hover:bg-amber-600 active:scale-[0.98] disabled:opacity-50"
          >
            <PlayCircle className="h-5 w-5" />
            Lanjutkan Pesanan
          </button>
        )}
      </div>
    </article>
  );
}

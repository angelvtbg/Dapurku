'use client';

import { AlertTriangle, Clock } from 'lucide-react';
import Link from 'next/link';
import { formatDateShort } from '@/lib/format';
import { Ingredient } from '@/types';

export function formatExpiryCountdown(daysLeft: number): string {
  if (daysLeft <= 0) return 'Hari ini!';
  if (daysLeft === 1) return '1 hari lagi';
  return `${daysLeft} hari lagi`;
}

export function ExpiryAlertBanner({
  ingredients,
  actionHref = '/waste',
  actionLabel = 'Lihat Laporan',
  compact = false,
}: {
  ingredients: Ingredient[];
  actionHref?: string;
  actionLabel?: string;
  compact?: boolean;
}) {
  const expiring = ingredients
    .filter(
      (i) =>
        i.current_stock > 0 &&
        i.days_to_expiry !== null &&
        i.days_to_expiry >= 0 &&
        i.days_to_expiry <= 7
    )
    .sort((a, b) => (a.days_to_expiry ?? 999) - (b.days_to_expiry ?? 999));

  if (expiring.length === 0) return null;

  const redItems = expiring.filter((i) => (i.days_to_expiry ?? 999) <= 3);
  const yellowItems = expiring.filter(
    (i) => (i.days_to_expiry ?? 999) >= 4 && (i.days_to_expiry ?? 999) <= 7
  );

  if (compact) {
    return (
      <div className="space-y-2">
        {redItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-red-400 bg-red-50 px-4 py-2.5 text-base text-red-950">
            <div className="flex items-center gap-2.5 flex-wrap">
              <AlertTriangle className="h-5 w-5 shrink-0 text-red-600" />
              <span className="rounded-md bg-red-600 px-2 py-0.5 text-xs font-black text-white">
                MERAH ≤ 3 HARI
              </span>
              <p className="font-semibold">
                {redItems
                  .map(
                    (i) =>
                      `${i.name} (${i.current_stock} ${i.unit} · ${formatExpiryCountdown(i.days_to_expiry!)})`
                  )
                  .join(' · ')}
              </p>
            </div>
            <Link
              href={actionHref}
              className="inline-flex min-h-[34px] items-center rounded-lg bg-red-600 px-3 py-1 text-sm font-bold text-white hover:bg-red-700"
            >
              {actionLabel}
            </Link>
          </div>
        )}

        {yellowItems.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-base text-amber-950">
            <div className="flex items-center gap-2.5 flex-wrap">
              <Clock className="h-5 w-5 shrink-0 text-amber-600" />
              <span className="rounded-md bg-amber-400 px-2 py-0.5 text-xs font-black text-amber-950">
                KUNING 4–7 HARI
              </span>
              <p className="font-semibold">
                {yellowItems
                  .map(
                    (i) =>
                      `${i.name} (${i.current_stock} ${i.unit} · ${formatExpiryCountdown(i.days_to_expiry!)})`
                  )
                  .join(' · ')}
              </p>
            </div>
            <Link
              href={actionHref}
              className="inline-flex min-h-[34px] items-center rounded-lg bg-amber-500 px-3 py-1 text-sm font-bold text-amber-950 hover:bg-amber-600 hover:text-white"
            >
              {actionLabel}
            </Link>
          </div>
        )}
      </div>
    );
  }

  return (
    <section className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
          <AlertTriangle className="h-5 w-5 text-red-600" />
          Peringatan Dini Kedaluwarsa (Urut Terdekat)
        </h2>
        <div className="flex items-center gap-2 text-xs font-black">
          <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-white">
            Merah ≤ 3 Hari ({redItems.length})
          </span>
          <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-amber-950">
            Kuning 4–7 Hari ({yellowItems.length})
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {expiring.map((item) => {
          const isRed = (item.days_to_expiry ?? 999) <= 3;
          return (
            <div
              key={item.id}
              className={`flex items-center justify-between gap-3 rounded-xl border-2 px-3.5 py-2.5 text-sm ${
                isRed
                  ? 'border-red-400 bg-red-50 text-red-950'
                  : 'border-amber-300 bg-amber-50 text-amber-950'
              }`}
            >
              <div>
                <p className="font-extrabold text-brand-ink">{item.name}</p>
                <p className="text-brand-muted">
                  Stok {item.current_stock} {item.unit} · Exp{' '}
                  {formatDateShort(item.nearest_expiry_date)}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-black ${
                  isRed ? 'bg-red-600 text-white' : 'bg-amber-400 text-amber-950'
                }`}
              >
                {formatExpiryCountdown(item.days_to_expiry!)}
              </span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

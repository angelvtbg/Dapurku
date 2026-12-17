'use client';

import { AlertTriangle, ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { Ingredient } from '@/types';

export function StockAlertBanner({ lowStockItems }: { lowStockItems: Ingredient[] }) {
  if (lowStockItems.length === 0) return null;

  const first = lowStockItems[0];
  const others = lowStockItems.length - 1;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-base text-amber-950">
      <div className="flex items-center gap-2.5">
        <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
        <p className="font-semibold">
          Stok Kritis:{' '}
          <span className="font-bold">
            {first.name} (sisa {first.current_stock} {first.unit}, ROP {first.reorder_point}{' '}
            {first.unit})
          </span>
          {others > 0 && ` dan ${others} bahan lainnya`} — Draf PO otomatis telah dikirim ke Staf
          Purchasing.
        </p>
      </div>
      <Link
        href="/replenishment"
        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-1.5 text-sm font-bold text-white hover:bg-amber-700"
      >
        Lihat Stok & PO
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  );
}

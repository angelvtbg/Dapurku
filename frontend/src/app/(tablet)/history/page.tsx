'use client';

import { History } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { formatClock, formatDateShort } from '@/lib/format';
import { Order } from '@/types';

export default function HistoryPage() {
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    async function load() {
      await api.ensureLocalDemoSession();
      const res = await api.getOrders({ includeHistory: true });
      setOrders(res.orders.filter((o) => o.status === 'COMPLETED' || o.status === 'CANCELLED'));
    }
    load();
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-black text-brand-ink flex items-center gap-2">
          <History className="h-6 w-6 text-brand-dark" />
          Riwayat Pesanan Selesai &amp; Dibatalkan
        </h1>
        <p className="text-base text-brand-muted">
          Catatan pesanan yang telah selesai diantar atau dibatalkan dari sistem reservasi/dapur.
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-brand-border bg-white shadow-sm">
        <table className="w-full text-left text-base">
          <thead className="border-b border-brand-border bg-brand-bg text-sm uppercase text-brand-muted">
            <tr>
              <th className="px-4 py-3 font-extrabold">Label Pelanggan</th>
              <th className="px-4 py-3 font-extrabold">Status</th>
              <th className="px-4 py-3 font-extrabold">Stasiun</th>
              <th className="px-4 py-3 font-extrabold">Item</th>
              <th className="px-4 py-3 font-extrabold">Est. Tiba</th>
              <th className="px-4 py-3 font-extrabold">Selesai / Diubah</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border">
            {orders.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-brand-muted font-semibold">
                  Belum ada riwayat pesanan.
                </td>
              </tr>
            ) : (
              orders.map((o) => (
                <tr key={o.id}>
                  <td className="px-4 py-3 font-bold text-brand-ink">
                    {o.customer_label}
                    {o.external_order_id && (
                      <div className="text-sm font-normal text-brand-muted">
                        {o.external_order_id}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-sm font-extrabold ${
                        o.status === 'COMPLETED'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {o.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm font-bold text-brand-ink">
                    {o.stations.join(', ')}
                  </td>
                  <td className="px-4 py-3 text-sm text-brand-muted">
                    {o.items.map((i) => `${i.quantity}x ${i.menu_name}`).join(', ')}
                  </td>
                  <td className="px-4 py-3 text-sm font-bold tabular-nums">
                    {formatClock(o.arrival_estimate)}
                  </td>
                  <td className="px-4 py-3 text-sm text-brand-muted tabular-nums">
                    {formatDateShort(o.completed_at || o.updated_at)}{' '}
                    {formatClock(o.completed_at || o.updated_at)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Order } from '@/types';

const QUICK_REASONS = [
  'Tamu menginformasikan datang terlambat',
  'Menunggu bahan baku dari gudang',
  'Stasiun grill sedang penuh (antrean tinggi)',
  'Permintaan perubahan catatan menu',
];

export function PauseDialog({
  order,
  onClose,
  onConfirm,
}: {
  order: Order | null;
  onClose: () => void;
  onConfirm: (orderId: string, reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState(QUICK_REASONS[0]);
  const [submitting, setSubmitting] = useState(false);

  if (!order) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!order || !reason.trim()) return;
    setSubmitting(true);
    try {
      await onConfirm(order.id, reason.trim());
      onClose();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-md rounded-2xl border border-brand-border bg-white p-6 shadow-2xl">
        <h3 className="text-xl font-extrabold text-brand-ink">
          Jeda Pesanan — {order.customer_label}
        </h3>
        <p className="mt-1 text-base text-brand-muted">
          Pilih atau tulis alasan jeda. Pesanan yang dijeda tidak masuk antrean aktif hingga
          dilanjutkan.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            {QUICK_REASONS.map((qr) => (
              <button
                key={qr}
                type="button"
                onClick={() => setReason(qr)}
                className={`rounded-lg px-3 py-1.5 text-sm font-bold border text-left ${
                  reason === qr
                    ? 'border-brand-dark bg-brand/30 text-brand-ink'
                    : 'border-brand-border bg-brand-bg text-brand-muted'
                }`}
              >
                {qr}
              </button>
            ))}
          </div>

          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            required
            className="w-full rounded-xl border border-brand-border px-3 py-2 text-base text-brand-ink focus:border-brand-dark focus:outline-none"
            placeholder="Alasan jeda..."
          />

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[46px] rounded-xl border border-brand-border px-4 text-base font-bold text-brand-muted hover:bg-slate-100"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[46px] rounded-xl bg-amber-500 px-5 text-base font-extrabold text-white hover:bg-amber-600 disabled:opacity-50"
            >
              {submitting ? 'Menyimpan...' : 'Jeda Pesanan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

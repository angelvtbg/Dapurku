'use client';

import {
  Activity,
  ArrowRight,
  BellRing,
  ChefHat,
  Monitor,
  Tablet,
  Trash2,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useScreenMode } from '@/hooks/useScreenMode';

export default function HomeLauncherPage() {
  const { recommendedMode, viewport } = useScreenMode();

  return (
    <main className="min-h-screen bg-brand-bg px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Hero Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-brand-border bg-white p-6 sm:p-8 shadow-sm">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-brand/30 px-3.5 py-1 text-s font-extrabold text-brand-ink">
              <ChefHat className="h-5 w-5" />
              <span>SMART KITCHEN DISPLAY SYSTEM (KDS) · ADAPTIVE MULTI-SCREEN</span>
            </div>
            <h1 className="text-4xl font-black tracking-tight text-brand-ink sm:text-5xl">
              DAPURKU
            </h1>
            <p className="max-w-2xl text-m text-brand-muted sm:text-lg">
              Pengaturan antrean masak berbasis estimasi kedatangan tamu dengan pemisahan peran
              layar antara <strong>Interactive Control View (Tablet)</strong> dan{' '}
              <strong>Glanceable Kiosk / Kitchen Display Mode (TV)</strong>.
            </p>
          </div>

          <div className="flex flex-col items-end gap-2">
            <div className="rounded-2xl border border-brand-border bg-brand-bg px-4 py-2.5 text-right text-sm">
              <p className="font-bold text-brand-muted">Deteksi Layar Saat Ini</p>
              <p className="font-extrabold text-brand-ink">
                {recommendedMode === 'tv' ? 'Layar Besar (Disarankan TV Kiosk)' : 'Tablet / Desktop (Disarankan Control View)'}
              </p>
              {viewport.width > 0 && (
                <p className="text-xs text-brand-muted tabular-nums">
                  {viewport.width} × {viewport.height}px
                </p>
              )}
            </div>
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 text-s font-extrabold text-brand-dark hover:underline"
            >
              <Users className="h-4 w-4" />
              Login / Pilih Peran Stakeholder
            </Link>
          </div>
        </header>

        <section className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-brand-border bg-white p-6 sm:p-8 shadow-sm">
          <div className="space-y-2">
            <h1 className="text-4xl font-black tracking-tight text-brand-ink sm:text-5xl">
              Angelin Viona Lumban Tobing
            </h1>
            <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-3xl font-bold text-brand-ink sm:text-4xl">
              231402083
            </h2>
            <div className="inline-flex items-center gap-2 rounded-full bg-brand/30 px-3.5 py-1 text-m font-extrabold text-brand-ink">
              <span>MANAJEMEN PROYEK TEKNOLOGI INFORMASI</span>
            </div>
            </div>
          </div>
        </section>

        {/* Adaptive Multi-Screen Choice */}
        <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <Link
            href="/control"
            className={`group flex flex-col justify-between rounded-3xl border-2 bg-white p-7 shadow-sm transition hover:shadow-md ${
              recommendedMode === 'tablet'
                ? 'border-brand ring-4 ring-brand/20'
                : 'border-brand-border'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="rounded-2xl bg-brand/30 p-3.5 text-brand-ink">
                  <Tablet className="h-8 w-8" />
                </div>
                {recommendedMode === 'tablet' && (
                  <span className="rounded-full bg-brand px-3 py-1 text-sm font-extrabold text-brand-ink">
                    DISARANKAN UNTUK PERANGKAT INI
                  </span>
                )}
              </div>
              <h2 className="mt-5 text-3xl font-black text-brand-ink">
                Interactive Control View (Tablet)
              </h2>
              <p className="mt-2 text-m text-brand-muted leading-relaxed">
                Antarmuka sentuh aktif untuk koki dan manajer dapur. Dilengkapi tombol satu sentuhan
                besar (<em>Mulai Masak, Jeda, Siap, Selesai</em>), manajemen menu, pencatatan food
                waste, draf PO otomatis, dan dashboard analitik.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 text-base font-extrabold text-brand-ink group-hover:translate-x-1 transition-transform">
              <span>Buka Tablet Control View</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </Link>

          <Link
            href="/tv"
            className={`group flex flex-col justify-between rounded-3xl border-2 bg-brand-kiosk p-7 text-white shadow-sm transition hover:shadow-lg ${
              recommendedMode === 'tv' ? 'border-brand ring-4 ring-brand/30' : 'border-teal-900'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="rounded-2xl bg-brand/20 p-3.5 text-brand">
                  <Monitor className="h-8 w-8" />
                </div>
                <span className="rounded-full bg-white/10 px-3 py-1 text-sm font-extrabold text-brand">
                  READ-ONLY KIOSK MODE
                </span>
              </div>
              <h2 className="mt-5 text-3xl font-black text-white">
                Glanceable Kiosk / KDS Mode (TV)
              </h2>
              <p className="mt-2 text-m text-teal-100/80 leading-relaxed">
                Tampilan layar besar berkontras tinggi khusus TV dapur (32–55+ inci) yang mudah
                dipindai dari jarak 2–4 meter. Tanpa tombol sentuh kecil, dilengkapi hitung mundur
                raksasa, filter stasiun, dan ticker peringatan bottleneck &amp; stok kritis.
              </p>
            </div>
            <div className="mt-6 inline-flex items-center gap-2 text-base font-extrabold text-brand group-hover:translate-x-1 transition-transform">
              <span>Buka TV Kitchen Display Mode</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </Link>
        </section>

        {/* 3 Stakeholder Value Modules */}
        <section className="space-y-3">
          <h2 className="text-base font-extrabold uppercase tracking-wider text-brand-muted">
            Modul Nilai Bisnis bagi Stakeholder
          </h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Link
              href="/analytics"
              className="rounded-2xl border border-brand-border bg-white p-5 hover:border-brand-dark transition"
            >
              <div className="flex items-center gap-2.5 text-brand-ink">
                <Activity className="h-5 w-5 text-red-600" />
                <span className="text-sm font-extrabold uppercase tracking-wide text-brand-muted">
                  Head Chef &amp; Manajer Ops
                </span>
              </div>
              <h3 className="mt-2 text-lg font-extrabold text-brand-ink">
                Kitchen Bottleneck &amp; Prep-Time Analytics
              </h3>
              <p className="mt-1 text-s text-brand-muted">
                Rata-rata waktu penyelesaian per stasiun &amp; heatmap jam sibuk untuk evaluasi
                alur kerja dan penjadwalan personel.
              </p>
            </Link>

            <Link
              href="/waste"
              className="rounded-2xl border border-brand-border bg-white p-5 hover:border-brand-dark transition"
            >
              <div className="flex items-center gap-2.5 text-brand-ink">
                <Trash2 className="h-5 w-5 text-amber-600" />
                <span className="text-sm font-extrabold uppercase tracking-wide text-brand-muted">
                  Owner &amp; Finance
                </span>
              </div>
              <h3 className="mt-2 text-lg font-extrabold text-brand-ink">
                Food Waste &amp; Expiry Loss Report
              </h3>
              <p className="mt-1 text-s text-brand-muted">
                Catat bahan busuk, kedaluwarsa, atau gagal masak beserta nominal kerugian food cost
                dan saran penyesuaian pembelian mingguan.
              </p>
            </Link>

            <Link
              href="/replenishment"
              className="rounded-2xl border border-brand-border bg-white p-5 hover:border-brand-dark transition"
            >
              <div className="flex items-center gap-2.5 text-brand-ink">
                <BellRing className="h-5 w-5 text-teal-600" />
                <span className="text-sm font-extrabold uppercase tracking-wide text-brand-muted">
                  Purchasing &amp; Kepala Gudang
                </span>
              </div>
              <h3 className="mt-2 text-lg font-extrabold text-brand-ink">
                Smart Auto-Replenishment &amp; Purchasing Alert
              </h3>
              <p className="mt-1 text-s text-brand-muted">
                Deteksi reorder point, buat draf PO otomatis, dan kirim notifikasi langsung khusus
                ke staf purchasing agar dapur tidak kehabisan bahan.
              </p>
            </Link>
          </div>
        </section>
      </div>
    </main>
  );
}

'use client';

import { Monitor, Save, Settings, Zap } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      await api.ensureLocalDemoSession();
      const res = await api.getSettings();
      setSettings(res.settings);
    }
    load();
  }, []);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 4000);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await api.updateSettings(settings);
      setSettings(res.settings);
      notify('Pengaturan dapur berhasil disimpan.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan');
    } finally {
      setSaving(false);
    }
  }

  async function triggerMockPartnerOrder() {
    setSimulating(true);
    try {
      const randomTable = Math.floor(20 + Math.random() * 30);
      await api.createManualOrder({
        customer_label: `Meja ${randomTable}`,
        arrival_estimate: new Date(Date.now() + 16 * 60_000).toISOString(),
        source: 'RESERVATION',
        items: [
          { menu_id: 'nasi-goreng', quantity: 1, excluded_ingredient_ids: ['ing-bakso'] },
          { menu_id: 'es-teh', quantity: 2, excluded_ingredient_ids: [] },
        ],
      });
      notify(`Simulasi pesanan Meja ${randomTable} berhasil dikirim ke Tablet & TV!`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengirim simulasi');
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-black text-brand-ink flex items-center gap-2">
          <Settings className="h-6 w-6 text-brand-dark" />
          Pengaturan Dapur &amp; Multi-Screen TV Kiosk
        </h1>
        <p className="text-sm text-brand-muted">
          Konfigurasi operasional dapur, ambang deteksi bottleneck, dan tautan khusus pemasangan
          layar TV per stasiun.
        </p>
      </div>

      {toast && (
        <div className="rounded-xl bg-brand-ink px-4 py-2.5 text-sm font-bold text-brand">
          {toast}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Settings Form */}
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-4"
        >
          <h2 className="text-base font-extrabold text-brand-ink">Parameter Operasional</h2>

          <div>
            <label className="block text-xs font-bold text-brand-muted mb-1">Nama Dapur</label>
            <input
              type="text"
              value={settings.kitchen_name || ''}
              onChange={(e) => setSettings({ ...settings, kitchen_name: e.target.value })}
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-sm font-semibold"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">
                Interval Scheduler (detik)
              </label>
              <input
                type="number"
                value={settings.scheduler_interval_sec || '15'}
                onChange={(e) =>
                  setSettings({ ...settings, scheduler_interval_sec: e.target.value })
                }
                className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-brand-muted mb-1">
                Ambang Bottleneck (%)
              </label>
              <input
                type="number"
                value={settings.bottleneck_threshold_pct || '125'}
                onChange={(e) =>
                  setSettings({ ...settings, bottleneck_threshold_pct: e.target.value })
                }
                className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-sm font-bold"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-brand-muted mb-1">
              Target Notifikasi Stok Kritis
            </label>
            <input
              type="text"
              value={
                settings.purchasing_alert_target ||
                'Staf Purchasing Internal (tanpa kirim ke supplier)'
              }
              readOnly
              className="w-full min-h-[44px] rounded-xl border border-brand-border bg-brand-bg px-3 text-xs font-bold text-brand-muted"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-brand px-5 text-sm font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </form>

        {/* TV Kiosk Links & Simulator */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-base font-extrabold text-brand-ink flex items-center gap-2">
              <Monitor className="h-5 w-5 text-brand-dark" />
              Tautan Cepat Layar TV Kiosk per Stasiun
            </h2>
            <p className="text-xs text-brand-muted">
              Buka URL berikut di browser Smart TV (mode fullscreen/kiosk) untuk pemantauan
              jarak jauh read-only:
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { label: 'TV Semua Stasiun', href: '/tv' },
                { label: 'TV Khusus GRILL', href: '/tv?station=GRILL' },
                { label: 'TV Khusus WOK', href: '/tv?station=WOK' },
                { label: 'TV Khusus FRYER', href: '/tv?station=FRYER' },
                { label: 'TV Khusus BAR', href: '/tv?station=BAR' },
              ].map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className="rounded-xl border border-brand-border bg-brand-kiosk px-3.5 py-2.5 text-xs font-extrabold text-brand hover:opacity-90 text-center"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-base font-extrabold text-brand-ink flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" />
              Uji Sinkronisasi Real-Time (Tablet ↔ TV)
            </h2>
            <p className="text-xs text-brand-muted">
              Kirim pesanan simulasi untuk menguji kemunculan antrean secara langsung pada layar
              Tablet dan TV tanpa refresh manual.
            </p>
            <button
              type="button"
              disabled={simulating}
              onClick={triggerMockPartnerOrder}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-brand-ink px-4 text-sm font-extrabold text-brand hover:opacity-90 disabled:opacity-50"
            >
              <Zap className="h-4 w-4" />
              {simulating ? 'Mengirim...' : 'Kirim 1 Pesanan Simulasi Sekarang'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

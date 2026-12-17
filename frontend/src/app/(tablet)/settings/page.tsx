'use client';

import {
  Contrast,
  Eye,
  Hand,
  Monitor,
  Moon,
  RotateCcw,
  Save,
  Settings,
  Sun,
  Type,
  Volume2,
  Zap,
} from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/lib/api';
import {
  ContrastMode,
  DEFAULT_DISPLAY_PREFS,
  DisplayPrefs,
  FontScaleMode,
  loadDisplayPrefs,
  playOrderChime,
  saveDisplayPrefs,
  ThemeMode,
  TouchMode,
} from '@/lib/displayPrefs';
import { ROLE_LABELS } from '@/lib/format';
import { MenuItem } from '@/types';

export default function SettingsPage() {
  const { user } = useAuth(true);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [displayPrefs, setDisplayPrefs] = useState<DisplayPrefs>(DEFAULT_DISPLAY_PREFS);
  const [saving, setSaving] = useState(false);
  const [simulating, setSimulating] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const canEditSettings =
    user?.role === 'HEAD_CHEF' || user?.role === 'OWNER_FINANCE' || user?.role === 'ADMIN';
  const canSimulateOrder =
    user?.role === 'KOKI' || user?.role === 'HEAD_CHEF' || user?.role === 'ADMIN';

  useEffect(() => {
    setDisplayPrefs(loadDisplayPrefs());
    async function load() {
      await api.ensureLocalDemoSession();
      const [setRes, menuRes] = await Promise.all([api.getSettings(), api.getMenus(true)]);
      setSettings(setRes.settings);
      setMenus(menuRes.menus.filter((m) => m.active));
    }
    load();
  }, []);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 4000);
  }

  function updatePrefs(patch: Partial<DisplayPrefs>) {
    const next = { ...displayPrefs, ...patch };
    setDisplayPrefs(next);
    saveDisplayPrefs(next);
    notify('Pengaturan tampilan & kenyamanan dapur langsung diterapkan.');
  }

  function resetPrefs() {
    setDisplayPrefs(DEFAULT_DISPLAY_PREFS);
    saveDisplayPrefs(DEFAULT_DISPLAY_PREFS);
    notify('Pengaturan tampilan dikembalikan ke bawaan.');
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!canEditSettings) return;
    setSaving(true);
    try {
      const intervalSec = Math.max(
        5,
        Math.min(300, Math.round(Number(settings.scheduler_interval_sec) || 15))
      );
      const thresholdPct = Math.max(
        100,
        Math.min(300, Math.round(Number(settings.bottleneck_threshold_pct) || 125))
      );
      const res = await api.updateSettings({
        kitchen_name: (settings.kitchen_name || 'Dapurku Resto & Kafe').trim(),
        scheduler_interval_sec: String(intervalSec),
        bottleneck_threshold_pct: String(thresholdPct),
      });
      setSettings(res.settings);
      notify(
        `Pengaturan aktif! Scheduler tiap ${intervalSec} dtk, ambang bottleneck ${thresholdPct}%, nama dapur "${res.settings.kitchen_name}".`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan');
    } finally {
      setSaving(false);
    }
  }

  async function triggerMockPartnerOrder() {
    if (!canSimulateOrder || menus.length === 0) return;
    setSimulating(true);
    try {
      const randomTable = Math.floor(20 + Math.random() * 30);
      const primaryMenu = menus[Math.floor(Math.random() * menus.length)];
      const secondMenu = menus.length > 1 ? menus.find((m) => m.id !== primaryMenu.id) : null;
      const items = [
        { menu_id: primaryMenu.id, quantity: 1, excluded_ingredient_ids: [] as string[] },
        ...(secondMenu
          ? [{ menu_id: secondMenu.id, quantity: 1, excluded_ingredient_ids: [] as string[] }]
          : []),
      ];

      await api.createManualOrder({
        customer_label: `Meja ${randomTable}`,
        arrival_estimate: new Date(Date.now() + 16 * 60_000).toISOString(),
        source: 'RESERVATION',
        items,
      });
      notify(
        `Simulasi pesanan Meja ${randomTable} (${primaryMenu.name}${secondMenu ? ` & ${secondMenu.name}` : ''}) terkirim ke Tablet & TV!`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal mengirim simulasi');
    } finally {
      setSimulating(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="inline-block rounded-full bg-brand/30 px-3 py-0.5 text-xs font-extrabold text-brand-ink">
            Tampilan: Semua Role · Operasional: Head Chef, Owner &amp; Admin
          </span>
          {user && (
            <span className="inline-block rounded-full bg-white border border-brand-border px-3 py-0.5 text-xs font-extrabold text-brand-ink">
              Role Aktif: {ROLE_LABELS[user.role]}
            </span>
          )}
        </div>
        <h1 className="text-3xl font-black text-brand-ink flex items-center gap-2">
          <Settings className="h-6 w-6 text-brand-dark" />
          Pengaturan Tampilan, Kenyamanan Dapur &amp; Operasional
        </h1>
        <p className="text-base text-brand-muted">
          Sesuaikan ukuran huruf, kontras, mode terang/gelap, serta fitur kenyamanan saat memasak
          (berlaku untuk semua role).
        </p>
      </div>

      {toast && (
        <div className="rounded-xl bg-brand-ink px-4 py-2.5 text-base font-bold text-brand">
          {toast}
        </div>
      )}

      {/* Display & Kitchen UX Settings (Available for ALL Roles) */}
      <section className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
              <Eye className="h-5 w-5 text-brand-dark" />
              Pengaturan Tampilan &amp; Kenyamanan Memasak
            </h2>
            <p className="text-sm text-brand-muted">
              Dirancang untuk kondisi dapur terang/beruap, tangan basah atau bersarung tangan,
              dan pemantauan jarak jauh tanpa menyentuh layar.
            </p>
          </div>
          <button
            type="button"
            onClick={resetPrefs}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-brand-border bg-brand-bg px-3 text-xs font-extrabold text-brand-ink hover:bg-brand/20"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Bawaan
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Font Scale */}
          <div className="rounded-xl border border-brand-border bg-brand-bg/50 p-4 space-y-2.5">
            <label className="flex items-center gap-1.5 text-sm font-extrabold text-brand-ink">
              <Type className="h-4 w-4 text-brand-dark" />
              Ukuran Font
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'normal', label: 'Normal' },
                  { id: 'large', label: 'Besar' },
                  { id: 'xlarge', label: 'Ekstra' },
                ] as { id: FontScaleMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePrefs({ fontScale: opt.id })}
                  className={`min-h-[42px] rounded-xl text-xs font-extrabold transition ${
                    displayPrefs.fontScale === opt.id
                      ? 'bg-brand text-brand-ink ring-2 ring-brand-dark/30'
                      : 'bg-white text-brand-muted border border-brand-border'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Font Contrast */}
          <div className="rounded-xl border border-brand-border bg-brand-bg/50 p-4 space-y-2.5">
            <label className="flex items-center gap-1.5 text-sm font-extrabold text-brand-ink">
              <Contrast className="h-4 w-4 text-brand-dark" />
              Kontras Font &amp; Garis
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'standard', label: 'Standar' },
                  { id: 'high', label: 'Kontras Tinggi' },
                ] as { id: ContrastMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePrefs({ contrastMode: opt.id })}
                  className={`min-h-[42px] rounded-xl text-xs font-extrabold transition ${
                    displayPrefs.contrastMode === opt.id
                      ? 'bg-brand text-brand-ink ring-2 ring-brand-dark/30'
                      : 'bg-white text-brand-muted border border-brand-border'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Light / Dark Mode */}
          <div className="rounded-xl border border-brand-border bg-brand-bg/50 p-4 space-y-2.5">
            <label className="flex items-center gap-1.5 text-sm font-extrabold text-brand-ink">
              {displayPrefs.themeMode === 'dark' ? (
                <Moon className="h-4 w-4 text-brand-dark" />
              ) : (
                <Sun className="h-4 w-4 text-amber-500" />
              )}
              Mode Tema (Light / Dark)
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'light', label: 'Light Mode' },
                  { id: 'dark', label: 'Dark Mode' },
                ] as { id: ThemeMode; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePrefs({ themeMode: opt.id })}
                  className={`min-h-[42px] rounded-xl text-xs font-extrabold transition ${
                    displayPrefs.themeMode === opt.id
                      ? 'bg-brand-ink text-brand ring-2 ring-brand/40'
                      : 'bg-white text-brand-muted border border-brand-border'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Kitchen Ergonomics Toggles */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() =>
              updatePrefs({
                touchMode: (displayPrefs.touchMode === 'glove' ? 'standard' : 'glove') as TouchMode,
              })
            }
            className={`flex flex-col items-start gap-1 rounded-xl border-2 p-3.5 text-left transition ${
              displayPrefs.touchMode === 'glove'
                ? 'border-brand-dark bg-brand/20'
                : 'border-brand-border bg-white'
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-brand-ink">
                <Hand className="h-4 w-4 text-brand-dark" />
                Tombol Tangan Basah
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                  displayPrefs.touchMode === 'glove'
                    ? 'bg-brand-ink text-brand'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {displayPrefs.touchMode === 'glove' ? 'AKTIF' : 'OFF'}
              </span>
            </div>
            <span className="text-xs text-brand-muted">
              Perbesar area sentuh tombol (&ge;54px) saat pakai sarung tangan / tangan basah.
            </span>
          </button>

          <button
            type="button"
            onClick={() => updatePrefs({ keepAwake: !displayPrefs.keepAwake })}
            className={`flex flex-col items-start gap-1 rounded-xl border-2 p-3.5 text-left transition ${
              displayPrefs.keepAwake
                ? 'border-brand-dark bg-brand/20'
                : 'border-brand-border bg-white'
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-brand-ink">
                <Monitor className="h-4 w-4 text-brand-dark" />
                Layar Tetap Menyala
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                  displayPrefs.keepAwake
                    ? 'bg-brand-ink text-brand'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {displayPrefs.keepAwake ? 'AKTIF' : 'OFF'}
              </span>
            </div>
            <span className="text-xs text-brand-muted">
              Mencegah layar Tablet/TV mati otomatis (Screen Wake Lock) saat memasak.
            </span>
          </button>

          <div
            className={`flex flex-col justify-between gap-2 rounded-xl border-2 p-3.5 text-left transition ${
              displayPrefs.soundAlert
                ? 'border-brand-dark bg-brand/20'
                : 'border-brand-border bg-white'
            }`}
          >
            <button
              type="button"
              onClick={() => updatePrefs({ soundAlert: !displayPrefs.soundAlert })}
              className="flex w-full flex-col items-start gap-1 text-left"
            >
              <div className="flex w-full items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-brand-ink">
                  <Volume2 className="h-4 w-4 text-brand-dark" />
                  Suara Pesanan Baru
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                    displayPrefs.soundAlert
                      ? 'bg-brand-ink text-brand'
                      : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {displayPrefs.soundAlert ? 'AKTIF' : 'OFF'}
                </span>
              </div>
              <span className="text-xs text-brand-muted">
                Bunyi chime saat pesanan masuk tanpa perlu terus melihat layar.
              </span>
            </button>
            <button
              type="button"
              onClick={() => playOrderChime()}
              className="self-start rounded-lg bg-white border border-brand-border px-2.5 py-1 text-[11px] font-extrabold text-brand-ink hover:bg-brand-bg"
            >
              Tes Suara Chime
            </button>
          </div>

          <button
            type="button"
            onClick={() => updatePrefs({ compactCards: !displayPrefs.compactCards })}
            className={`flex flex-col items-start gap-1 rounded-xl border-2 p-3.5 text-left transition ${
              displayPrefs.compactCards
                ? 'border-brand-dark bg-brand/20'
                : 'border-brand-border bg-white'
            }`}
          >
            <div className="flex w-full items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-brand-ink">
                <Settings className="h-4 w-4 text-brand-dark" />
                Kartu Ringkas Jam Sibuk
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-black ${
                  displayPrefs.compactCards
                    ? 'bg-brand-ink text-brand'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {displayPrefs.compactCards ? 'AKTIF' : 'OFF'}
              </span>
            </div>
            <span className="text-xs text-brand-muted">
              Padatkan jarak kartu agar lebih banyak antrean terlihat tanpa banyak scroll.
            </span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Settings Form */}
        <form
          onSubmit={handleSave}
          className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-4"
        >
          <h2 className="text-lg font-extrabold text-brand-ink">Parameter Operasional</h2>

          <div>
            <label className="block text-sm font-bold text-brand-muted mb-1">Nama Dapur</label>
            <input
              type="text"
              disabled={!canEditSettings}
              value={settings.kitchen_name || ''}
              onChange={(e) => setSettings({ ...settings, kitchen_name: e.target.value })}
              className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-semibold disabled:bg-slate-100 disabled:text-slate-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Interval Scheduler (5–300 dtk)
              </label>
              <input
                type="number"
                min={5}
                max={300}
                disabled={!canEditSettings}
                value={settings.scheduler_interval_sec || '15'}
                onChange={(e) =>
                  setSettings({ ...settings, scheduler_interval_sec: e.target.value })
                }
                className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-bold disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-brand-muted mb-1">
                Ambang Bottleneck (100–300%)
              </label>
              <input
                type="number"
                min={100}
                max={300}
                disabled={!canEditSettings}
                value={settings.bottleneck_threshold_pct || '125'}
                onChange={(e) =>
                  setSettings({ ...settings, bottleneck_threshold_pct: e.target.value })
                }
                className="w-full min-h-[44px] rounded-xl border border-brand-border px-3 text-base font-bold disabled:bg-slate-100 disabled:text-slate-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-brand-muted mb-1">
              Target Notifikasi Stok Kritis
            </label>
            <input
              type="text"
              value={
                settings.purchasing_alert_target ||
                'Staf Purchasing Internal (tanpa kirim ke supplier)'
              }
              readOnly
              className="w-full min-h-[44px] rounded-xl border border-brand-border bg-brand-bg px-3 text-sm font-bold text-brand-muted"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !canEditSettings}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-brand px-5 text-base font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Save className="h-4 w-4" />
            {saving
              ? 'Menyimpan...'
              : canEditSettings
                ? 'Simpan Pengaturan'
                : 'Hanya Head Chef / Owner / Admin'}
          </button>
        </form>

        {/* TV Kiosk Links & Simulator */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
              <Monitor className="h-5 w-5 text-brand-dark" />
              Tautan Cepat Layar TV Kiosk per Stasiun
            </h2>
            <p className="text-sm text-brand-muted">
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
                  className="rounded-xl border border-brand-border bg-brand-kiosk px-3.5 py-2.5 text-sm font-extrabold text-brand hover:opacity-90 text-center"
                >
                  {link.label}
                </Link>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-3">
            <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
              <Zap className="h-5 w-5 text-amber-500" />
              Uji Sinkronisasi Real-Time (Tablet ↔ TV)
            </h2>
            <p className="text-sm text-brand-muted">
              Kirim pesanan simulasi dari daftar menu aktif ({menus.length} menu) untuk menguji
              sinkronisasi antrean pada Tablet dan TV tanpa refresh manual.
            </p>
            <button
              type="button"
              disabled={simulating || !canSimulateOrder || menus.length === 0}
              onClick={triggerMockPartnerOrder}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-brand-ink px-4 text-base font-extrabold text-brand hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <Zap className="h-4 w-4" />
              {simulating
                ? 'Mengirim...'
                : canSimulateOrder
                  ? 'Kirim 1 Pesanan Simulasi Sekarang'
                  : 'Khusus Koki / Head Chef / Admin'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

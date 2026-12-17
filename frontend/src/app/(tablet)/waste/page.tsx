'use client';

import { AlertTriangle, Lightbulb, Plus, Trash2, TrendingDown } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { WasteEntryDialog } from '@/components/waste/WasteEntryDialog';
import { api } from '@/lib/api';
import { formatDateShort, formatRupiah, WASTE_REASON_LABELS } from '@/lib/format';
import { FoodWasteLog, FoodWasteReport, Ingredient, MenuItem } from '@/types';

export default function FoodWasteReportPage() {
  const [days, setDays] = useState(7);
  const [report, setReport] = useState<FoodWasteReport | null>(null);
  const [logs, setLogs] = useState<FoodWasteLog[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [menus, setMenus] = useState<MenuItem[]>([]);
  const [showDialog, setShowDialog] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    await api.ensureLocalDemoSession();
    const [repRes, logRes, ingRes, mnRes] = await Promise.all([
      api.getWasteReport(days),
      api.getWasteLogs(days),
      api.getIngredients(),
      api.getMenus(),
    ]);
    setReport(repRes.report);
    setLogs(logRes.logs);
    setIngredients(ingRes.ingredients);
    setMenus(mnRes.menus);
  }, [days]);

  useEffect(() => {
    load();
  }, [load]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((c) => (c === msg ? null : c)), 4000);
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="inline-block rounded-full bg-amber-100 px-3 py-0.5 text-sm font-extrabold text-amber-900">
            Stakeholder: Owner &amp; Finance
          </span>
          <h1 className="mt-1 text-3xl font-black text-brand-ink flex items-center gap-2">
            <Trash2 className="h-6 w-6 text-red-600" />
            Food Waste &amp; Expiry Loss Report
          </h1>
          <p className="text-base text-brand-muted">
            Catat bahan baku yang terbuang karena busuk, kedaluwarsa, atau gagal masak beserta
            nominal kerugian food cost untuk menyesuaikan porsi pembelian minggu berikutnya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl border border-brand-border bg-white p-1">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-lg px-3 py-1.5 text-sm font-extrabold ${
                  days === d ? 'bg-brand text-brand-ink' : 'text-brand-muted'
                }`}
              >
                {d} Hari
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowDialog(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-red-600 px-4 text-base font-extrabold text-white shadow-sm hover:bg-red-700"
          >
            <Plus className="h-4 w-4" />
            Catat Pemborosan Bahan
          </button>
        </div>
      </div>

      {toast && (
        <div className="rounded-xl bg-brand-ink px-4 py-2.5 text-base font-bold text-brand">
          {toast}
        </div>
      )}

      {/* KPI Cards */}
      {report && (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-2xl border border-red-200 bg-white p-5 shadow-sm">
              <p className="text-sm font-extrabold uppercase text-red-700">
                Total Kerugian Food Cost ({days} Hari)
              </p>
              <p className="mt-2 text-4xl font-black text-red-700 tabular-nums">
                {formatRupiah(report.summary.total_loss_amount)}
              </p>
              <p className="mt-1 text-sm text-brand-muted">
                Dari {report.summary.total_incidents} kejadian bahan terbuang tercatat
              </p>
            </div>

            <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
              <p className="text-sm font-extrabold uppercase text-amber-800">
                Bahan Mendekati Kedaluwarsa (&le; 7 Hari)
              </p>
              <p className="mt-2 text-4xl font-black text-amber-700 tabular-nums">
                {report.summary.expiring_soon_count} Bahan
              </p>
              <p className="mt-1 text-sm text-brand-muted">
                <span className="font-extrabold text-red-700">
                  Merah &le;3h: {report.summary.expiring_red_count}
                </span>{' '}
                ·{' '}
                <span className="font-extrabold text-amber-700">
                  Kuning 4–7h: {report.summary.expiring_yellow_count}
                </span>{' '}
                · Risiko:{' '}
                <strong className="text-amber-900">
                  {formatRupiah(
                    report.expiring_soon.reduce((s, e) => s + e.potential_loss, 0)
                  )}
                </strong>
              </p>
            </div>

            <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
              <p className="text-sm font-extrabold uppercase text-brand-muted">
                Penyebab Kerugian Terbesar
              </p>
              <p className="mt-2 text-3xl font-black text-brand-ink">
                {report.by_reason[0]
                  ? WASTE_REASON_LABELS[report.by_reason[0].reason]
                  : 'Belum ada data'}
              </p>
              <p className="mt-1 text-sm text-brand-muted">
                {report.by_reason[0]
                  ? `${report.by_reason[0].share_pct}% dari total kerugian (${formatRupiah(
                      report.by_reason[0].total_loss
                    )})`
                  : '-'}
              </p>
            </div>
          </div>

          {/* Breakdown & Recommendations */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Breakdown by Reason + Top Drivers */}
            <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm space-y-5">
              <div>
                <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
                  <TrendingDown className="h-5 w-5 text-red-600" />
                  Rincian Kerugian per Penyebab
                </h2>
                <div className="mt-3 space-y-3">
                  {report.by_reason.map((item) => (
                    <div key={item.reason} className="space-y-1">
                      <div className="flex justify-between text-sm font-bold">
                        <span className="text-brand-ink">
                          {WASTE_REASON_LABELS[item.reason]} ({item.incidents_count}x)
                        </span>
                        <span className="text-red-700 tabular-nums">
                          {formatRupiah(item.total_loss)} ({item.share_pct}%)
                        </span>
                      </div>
                      <div className="h-3 w-full rounded-full bg-brand-bg overflow-hidden">
                        <div
                          className="h-full rounded-full bg-red-500"
                          style={{ width: `${Math.max(4, item.share_pct)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border-t border-brand-border pt-4">
                <h3 className="text-base font-extrabold text-brand-ink">
                  Top Bahan Penyumbang Kerugian
                </h3>
                <div className="mt-2 space-y-2">
                  {report.top_drivers.map((d) => (
                    <div
                      key={d.ingredient_id}
                      className="flex items-center justify-between rounded-xl border border-brand-border bg-brand-bg/60 px-3.5 py-2.5 text-base"
                    >
                      <div>
                        <p className="font-bold text-brand-ink">{d.ingredient_name}</p>
                        <p className="text-sm text-brand-muted">
                          Terbuang {d.total_quantity_wasted} {d.unit} ({d.incidents_count} kejadian)
                        </p>
                      </div>
                      <span className="font-black text-red-700 tabular-nums">
                        {formatRupiah(d.total_loss)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Owner Recommendations & Expiring Risk */}
            <div className="space-y-5">
              <div className="rounded-2xl border border-brand bg-white p-5 shadow-sm">
                <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
                  <Lightbulb className="h-5 w-5 text-brand-dark" />
                  Rekomendasi Penyesuaian Pembelian Minggu Berikutnya
                </h2>
                <ul className="mt-3 space-y-2.5">
                  {report.recommendations.map((rec) => (
                    <li
                      key={rec.ingredient_id}
                      className="rounded-xl border border-brand/50 bg-brand/15 p-3 text-sm font-semibold text-brand-ink leading-relaxed"
                    >
                      {rec.action_text}
                    </li>
                  ))}
                </ul>
              </div>

              {report.expiring_soon.length > 0 && (
                <div className="rounded-2xl border border-brand-border bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold text-brand-ink flex items-center gap-2">
                      <AlertTriangle className="h-5 w-5 text-red-600" />
                      Peringatan Dini Bahan Hampir Kedaluwarsa (Urut Terdekat)
                    </h2>
                    <div className="flex items-center gap-1.5 text-xs font-black">
                      <span className="rounded-full bg-red-600 px-2.5 py-0.5 text-white">
                        Merah &le;3h ({report.summary.expiring_red_count})
                      </span>
                      <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-amber-950">
                        Kuning 4–7h ({report.summary.expiring_yellow_count})
                      </span>
                    </div>
                  </div>
                  <div className="mt-3 space-y-2">
                    {report.expiring_soon.map((e) => {
                      const isRed = e.expiry_level === 'RED' || e.days_left <= 3;
                      return (
                        <div
                          key={e.id}
                          className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm border-2 ${
                            isRed
                              ? 'border-red-400 bg-red-50'
                              : 'border-amber-300 bg-amber-50'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`rounded-md px-2 py-0.5 text-xs font-black ${
                                  isRed
                                    ? 'bg-red-600 text-white'
                                    : 'bg-amber-400 text-amber-950'
                                }`}
                              >
                                {e.days_left <= 0 ? 'HARI INI' : `${e.days_left} hari lagi`}
                              </span>
                              <p className="font-extrabold text-brand-ink">{e.name}</p>
                            </div>
                            <p className="mt-0.5 text-brand-muted">
                              Stok {e.current_stock} {e.unit} · Exp{' '}
                              {formatDateShort(e.nearest_expiry_date)}
                            </p>
                          </div>
                          <span
                            className={`font-black ${
                              isRed ? 'text-red-700' : 'text-amber-800'
                            }`}
                          >
                            Risiko {formatRupiah(e.potential_loss)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Waste Log Table */}
      <div className="rounded-2xl border border-brand-border bg-white shadow-sm overflow-hidden">
        <div className="border-b border-brand-border px-5 py-3.5">
          <h2 className="text-lg font-extrabold text-brand-ink">Riwayat Pencatatan Pemborosan</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="bg-brand-bg text-sm uppercase text-brand-muted border-b border-brand-border">
              <tr>
                <th className="px-4 py-3 font-extrabold">Tanggal</th>
                <th className="px-4 py-3 font-extrabold">Bahan</th>
                <th className="px-4 py-3 font-extrabold">Jumlah</th>
                <th className="px-4 py-3 font-extrabold">Penyebab</th>
                <th className="px-4 py-3 font-extrabold">Kerugian</th>
                <th className="px-4 py-3 font-extrabold">Dicatat Oleh</th>
                <th className="px-4 py-3 font-extrabold">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-brand-bg/40">
                  <td className="px-4 py-3 text-sm font-semibold text-brand-muted whitespace-nowrap">
                    {formatDateShort(log.recorded_at)}
                  </td>
                  <td className="px-4 py-3 font-bold text-brand-ink">
                    <div>{log.ingredient_name}</div>
                    {log.menu_name && (
                      <span className="inline-block mt-0.5 rounded bg-brand/25 px-1.5 py-0.5 text-[11px] font-extrabold text-brand-ink">
                        Menu: {log.menu_name}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-bold tabular-nums">
                    {log.quantity_wasted} {log.unit}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-sm font-extrabold text-red-800">
                      {WASTE_REASON_LABELS[log.reason]}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-black text-red-700 tabular-nums">
                    {formatRupiah(log.estimated_loss_amount)}
                  </td>
                  <td className="px-4 py-3 text-sm font-semibold text-brand-muted">
                    {log.recorded_by}
                  </td>
                  <td className="px-4 py-3 text-sm text-brand-muted">{log.notes || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <WasteEntryDialog
        open={showDialog}
        ingredients={ingredients}
        menus={menus}
        onClose={() => setShowDialog(false)}
        onSubmitIngredient={async (payload) => {
          const res = await api.recordWaste(payload);
          await load();
          const poMsg = res.stock_update?.auto_po?.created
            ? ' Stok menyentuh ROP sehingga draf PO otomatis dikirim ke Staf Purchasing!'
            : '';
          notify(
            `Pemborosan tercatat (kerugian ${formatRupiah(res.waste.estimated_loss_amount)}).${poMsg}`
          );
        }}
        onSubmitMenu={async (payload) => {
          const res = await api.recordMenuWaste(payload);
          await load();
          const poMsg =
            res.triggered_pos.length > 0
              ? ' Stok menyentuh ROP sehingga draf PO otomatis dikirim ke Staf Purchasing!'
              : '';
          notify(
            `Pemborosan ${res.portions_wasted}x ${res.menu_name} tercatat (${res.waste_logs.length} bahan dikurangi, rugi ${formatRupiah(res.total_loss_amount)}).${poMsg}`
          );
        }}
      />
    </div>
  );
}

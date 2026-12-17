'use client';

import { ChefHat, Monitor, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { api } from '@/lib/api';

const DEMO_ACCOUNTS = [
  { username: 'koki', label: 'Koki Dapur', role: 'KOKI', redirect: '/control' },
  { username: 'chef', label: 'Head Chef & Manajer Ops', role: 'HEAD_CHEF', redirect: '/analytics' },
  { username: 'purchasing', label: 'Staf Purchasing & Gudang', role: 'PURCHASING', redirect: '/replenishment' },
  { username: 'owner', label: 'Owner & Finance', role: 'OWNER_FINANCE', redirect: '/waste' },
  { username: 'admin', label: 'Administrator (Akses Penuh)', role: 'ADMIN', redirect: '/control' },
];

export default function LoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('dapurku123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function doLogin(u: string, p: string, targetRoute = '/control') {
    setError('');
    setLoading(true);
    try {
      await api.login(u, p);
      router.push(targetRoute);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal');
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen bg-brand-bg flex items-center justify-center p-4">
      <div className="w-full max-w-3xl grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Form Card */}
        <div className="rounded-3xl border border-brand-border bg-white p-7 shadow-sm">
          <div className="flex items-center gap-2.5">
            <div className="rounded-2xl bg-brand p-2.5 text-brand-ink">
              <ChefHat className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-black text-brand-ink">Login Dapurku</h1>
              <p className="text-sm text-brand-muted">Jaringan Lokal Dapur · RBAC Aktif</p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              doLogin(username, password, '/control');
            }}
            className="mt-6 space-y-4"
          >
            <div>
              <label className="block text-sm font-bold text-brand-muted mb-1">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                className="w-full min-h-[46px] rounded-xl border border-brand-border px-3.5 text-base font-semibold"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-brand-muted mb-1">Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full min-h-[46px] rounded-xl border border-brand-border px-3.5 text-base font-semibold"
              />
            </div>

            {error && (
              <p className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm font-bold text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-brand text-base font-extrabold text-brand-ink hover:bg-brand-dark hover:text-white disabled:opacity-50"
            >
              {loading ? 'Memproses...' : 'Masuk ke Tablet Control'}
            </button>
          </form>

          <div className="mt-5 border-t border-brand-border pt-4">
            <Link
              href="/tv"
              className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-brand-kiosk px-4 text-base font-extrabold text-brand hover:opacity-95"
            >
              <Monitor className="h-4 w-4" />
              Buka Layar TV Kiosk (Read-Only)
            </Link>
          </div>
        </div>

        {/* Quick Stakeholder Role Picker */}
        <div className="rounded-3xl border border-brand-border bg-white p-7 shadow-sm flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2 text-brand-ink">
              <ShieldCheck className="h-5 w-5 text-brand-dark" />
              <h2 className="text-lg font-extrabold">Masuk Cepat Peran Stakeholder</h2>
            </div>
            <p className="mt-1 text-sm text-brand-muted">
              Pilih peran untuk simulasi UAT (password default semua akun demo:{' '}
              <code className="rounded bg-brand-bg px-1.5 py-0.5 font-bold">dapurku123</code>).
            </p>

            <div className="mt-4 space-y-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.username}
                  type="button"
                  disabled={loading}
                  onClick={() => doLogin(acc.username, 'dapurku123', acc.redirect)}
                  className="flex w-full min-h-[50px] items-center justify-between rounded-xl border border-brand-border bg-brand-bg/60 px-4 py-2 text-left hover:border-brand-dark hover:bg-brand/15 transition"
                >
                  <div>
                    <p className="text-base font-extrabold text-brand-ink">{acc.label}</p>
                    <p className="text-xs font-semibold text-brand-muted">
                      user: {acc.username} · role: {acc.role}
                    </p>
                  </div>
                  <span className="rounded-lg bg-white px-2.5 py-1 text-sm font-extrabold text-brand-dark border border-brand-border">
                    Masuk →
                  </span>
                </button>
              ))}
            </div>
          </div>

          <Link
            href="/"
            className="mt-4 text-center text-sm font-bold text-brand-muted hover:text-brand-ink"
          >
            ← Kembali ke Pilihan Layar
          </Link>
        </div>
      </div>
    </main>
  );
}

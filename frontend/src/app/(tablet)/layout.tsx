'use client';

import {
  Activity,
  Bell,
  ChefHat,
  ClipboardList,
  History,
  LogIn,
  PackageCheck,
  Settings,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import React, { useCallback, useEffect, useState } from 'react';
import { ScreenModeSwitcher } from '@/components/kitchen/ScreenModeSwitcher';
import { useAuth } from '@/hooks/useAuth';
import { useRealtimeSync } from '@/hooks/useRealtimeSync';
import { api } from '@/lib/api';
import { ROLE_LABELS } from '@/lib/format';

const NAV_ITEMS = [
  { href: '/control', label: 'Antrean', icon: ClipboardList },
  { href: '/menus', label: 'Menu', icon: UtensilsCrossed },
  { href: '/waste', label: 'Food Waste', icon: Trash2 },
  { href: '/replenishment', label: 'Stok & PO', icon: PackageCheck },
  { href: '/analytics', label: 'Analitik', icon: Activity },
  { href: '/history', label: 'Riwayat', icon: History },
  { href: '/settings', label: 'Setelan', icon: Settings },
];

export default function TabletLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const [kitchenName, setKitchenName] = useState('DAPURKU');

  const loadUnread = useCallback(async () => {
    try {
      const [notifRes, ingRes, setRes] = await Promise.all([
        api.getPurchasingNotifications(50),
        api.getIngredients(),
        api.getSettings(),
      ]);
      if (setRes.settings?.kitchen_name) {
        setKitchenName(setRes.settings.kitchen_name);
      }
      const lowStockIds = new Set(
        ingRes.ingredients.filter((i) => i.is_low_stock).map((i) => i.id)
      );

      // Only count unread notifications if there are active low-stock ingredients
      // or the notification is not tied to an ingredient that is already back in safe stock
      const activeUnread =
        lowStockIds.size === 0
          ? 0
          : notifRes.notifications.filter(
              (n) => !n.is_read && (!n.ingredient_id || lowStockIds.has(n.ingredient_id))
            ).length;

      setUnreadCount(activeUnread);
    } catch {
      // ignore if backend starting
    }
  }, []);

  useEffect(() => {
    loadUnread();
    const timer = setInterval(loadUnread, 10000);
    return () => clearInterval(timer);
  }, [pathname, loadUnread]);

  useRealtimeSync((ev) => {
    if (
      ev.type === 'stock.updated' ||
      ev.type === 'stock.low_alert' ||
      ev.type === 'purchase_order.draft_created' ||
      ev.type === 'waste.recorded' ||
      ev.type === 'settings.updated'
    ) {
      loadUnread();
    }
  });

  return (
    <div className="min-h-screen flex flex-col bg-brand-bg pb-20">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-brand-border bg-white/95 backdrop-blur px-4 py-2.5 shadow-sm">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/" className="flex items-center gap-2">
              <div className="rounded-xl bg-brand p-2 text-brand-ink">
                <ChefHat className="h-5 w-5" />
              </div>
              <div>
                <span className="text-xl font-black tracking-tight text-brand-ink">
                  {kitchenName}
                </span>
                <span className="ml-2 hidden sm:inline-block rounded-md bg-brand/30 px-2 py-0.5 text-xs font-extrabold text-brand-ink">
                  Interactive Control View
                </span>
              </div>
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <ScreenModeSwitcher current="tablet" />

            <Link
              href="/replenishment"
              className="relative inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-brand-border bg-white px-3 text-sm font-bold text-brand-ink hover:bg-brand-bg"
              title="Notifikasi Stok Kritis untuk Staf Purchasing"
            >
              <Bell className="h-4 w-4 text-amber-600" />
              <span className="hidden md:inline">Alert Purchasing</span>
              {unreadCount > 0 && (
                <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-red-600 px-1.5 text-xs font-extrabold text-white">
                  {unreadCount}
                </span>
              )}
            </Link>

            <Link
              href="/login"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-brand-ink px-3 text-sm font-bold text-brand hover:opacity-90"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>{user ? ROLE_LABELS[user.role] : 'Login'}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-5">{children}</main>

      {/* Bottom Touch-Friendly Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-brand-border bg-white/95 backdrop-blur shadow-[0_-4px_16px_rgba(24,51,47,0.06)]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between overflow-x-auto px-2 py-1.5 gap-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[52px] min-w-[82px] flex-1 flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-sm font-extrabold transition ${
                  active
                    ? 'bg-brand text-brand-ink shadow-sm'
                    : 'text-brand-muted hover:bg-brand-bg hover:text-brand-ink'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="whitespace-nowrap">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
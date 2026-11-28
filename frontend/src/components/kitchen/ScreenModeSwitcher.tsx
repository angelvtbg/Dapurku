'use client';

import { Monitor, Tablet } from 'lucide-react';
import Link from 'next/link';

export function ScreenModeSwitcher({ current }: { current: 'tablet' | 'tv' }) {
  return (
    <div className="inline-flex items-center rounded-xl border border-brand-border bg-white p-1">
      <Link
        href="/control"
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
          current === 'tablet'
            ? 'bg-brand text-brand-ink shadow-sm'
            : 'text-brand-muted hover:text-brand-ink'
        }`}
      >
        <Tablet className="h-3.5 w-3.5" />
        <span>Tablet Control</span>
      </Link>
      <Link
        href="/tv"
        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
          current === 'tv'
            ? 'bg-brand-kiosk text-brand shadow-sm'
            : 'text-brand-muted hover:text-brand-ink'
        }`}
      >
        <Monitor className="h-3.5 w-3.5" />
        <span>Mode TV Kiosk</span>
      </Link>
    </div>
  );
}

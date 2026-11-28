'use client';

import { Wifi, WifiOff } from 'lucide-react';

export function ConnectionStatus({
  connected,
  dark = false,
}: {
  connected: boolean;
  dark?: boolean;
}) {
  return (
    <div
      className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold tracking-wide ${
        connected
          ? dark
            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
            : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
          : dark
            ? 'bg-red-500/20 text-red-300 border border-red-400/40'
            : 'bg-red-100 text-red-900 border border-red-300'
      }`}
    >
      {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
      <span>{connected ? 'LIVE SINKRON' : 'MENGHUBUNGKAN...'}</span>
    </div>
  );
}

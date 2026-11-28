'use client';

import React from 'react';

export function StatusColumn({
  title,
  count,
  accentClass,
  badgeClass,
  children,
}: {
  title: string;
  count: number;
  accentClass: string;
  badgeClass: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col rounded-2xl border border-brand-border bg-white/75 shadow-sm overflow-hidden">
      <header className={`flex items-center justify-between px-4 py-3 border-b ${accentClass}`}>
        <h2 className="text-base font-extrabold tracking-wide uppercase text-brand-ink">{title}</h2>
        <span className={`rounded-full px-3 py-0.5 text-sm font-extrabold ${badgeClass}`}>
          {count}
        </span>
      </header>
      <div className="flex-1 space-y-3 p-3.5">{children}</div>
    </section>
  );
}

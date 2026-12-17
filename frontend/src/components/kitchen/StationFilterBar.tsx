'use client';

import { KitchenStation } from '@/types';

export function StationFilterBar({
  stations,
  selected,
  onSelect,
  dark = false,
}: {
  stations: KitchenStation[];
  selected: string;
  onSelect: (code: string) => void;
  dark?: boolean;
}) {
  const options = [{ code: 'ALL', name: 'Semua Stasiun' }, ...stations];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((st) => {
        const active = selected === st.code;
        return (
          <button
            key={st.code}
            type="button"
            onClick={() => onSelect(st.code)}
            className={`min-h-[42px] rounded-xl px-4 py-2 text-base font-bold transition-colors ${
              active
                ? 'bg-brand text-brand-ink shadow-sm ring-2 ring-brand-dark/30'
                : dark
                  ? 'bg-white/10 text-teal-100 hover:bg-white/20'
                  : 'bg-white text-brand-muted border border-brand-border hover:bg-brand/15 hover:text-brand-ink'
            }`}
          >
            {st.code === 'ALL' ? 'Semua' : st.code}
          </button>
        );
      })}
    </div>
  );
}

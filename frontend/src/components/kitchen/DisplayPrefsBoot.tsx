'use client';

import { useEffect } from 'react';
import {
  applyDisplayPrefsToDOM,
  DISPLAY_PREFS_EVENT,
  DisplayPrefs,
  loadDisplayPrefs,
} from '@/lib/displayPrefs';

export function DisplayPrefsBoot() {
  useEffect(() => {
    let wakeLock: { release?: () => Promise<void> } | null = null;

    async function syncWakeLock(enabled: boolean) {
      try {
        if (!enabled) {
          await wakeLock?.release?.();
          wakeLock = null;
          return;
        }
        const nav = navigator as Navigator & {
          wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
        };
        if (nav.wakeLock && !wakeLock) {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {
        // WakeLock unsupported or denied
      }
    }

    const initial = loadDisplayPrefs();
    applyDisplayPrefsToDOM(initial);
    syncWakeLock(initial.keepAwake);

    const onChange = (e: Event) => {
      const detail = (e as CustomEvent<DisplayPrefs>).detail || loadDisplayPrefs();
      applyDisplayPrefsToDOM(detail);
      syncWakeLock(detail.keepAwake);
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === 'dapurku_display_prefs') {
        const next = loadDisplayPrefs();
        applyDisplayPrefsToDOM(next);
        syncWakeLock(next.keepAwake);
      }
    };

    window.addEventListener(DISPLAY_PREFS_EVENT, onChange);
    window.addEventListener('storage', onStorage);

    return () => {
      window.removeEventListener(DISPLAY_PREFS_EVENT, onChange);
      window.removeEventListener('storage', onStorage);
      wakeLock?.release?.().catch(() => {});
    };
  }, []);

  return null;
}

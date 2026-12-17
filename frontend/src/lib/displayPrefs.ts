export type FontScaleMode = 'normal' | 'large' | 'xlarge';
export type ContrastMode = 'standard' | 'high';
export type ThemeMode = 'light' | 'dark';
export type TouchMode = 'standard' | 'glove';

export interface DisplayPrefs {
  fontScale: FontScaleMode;
  contrastMode: ContrastMode;
  themeMode: ThemeMode;
  touchMode: TouchMode;
  keepAwake: boolean;
  soundAlert: boolean;
  compactCards: boolean;
}

export const DEFAULT_DISPLAY_PREFS: DisplayPrefs = {
  fontScale: 'normal',
  contrastMode: 'standard',
  themeMode: 'light',
  touchMode: 'standard',
  keepAwake: true,
  soundAlert: true,
  compactCards: false,
};

const STORAGE_KEY = 'dapurku_display_prefs';
export const DISPLAY_PREFS_EVENT = 'dapurku:display-prefs-changed';

export function loadDisplayPrefs(): DisplayPrefs {
  if (typeof window === 'undefined') return DEFAULT_DISPLAY_PREFS;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DISPLAY_PREFS;
    const parsed = JSON.parse(raw) as Partial<DisplayPrefs>;
    return {
      ...DEFAULT_DISPLAY_PREFS,
      ...parsed,
    };
  } catch {
    return DEFAULT_DISPLAY_PREFS;
  }
}

export function applyDisplayPrefsToDOM(prefs: DisplayPrefs) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-font-scale', prefs.fontScale);
  root.setAttribute('data-contrast', prefs.contrastMode);
  root.setAttribute('data-theme', prefs.themeMode);
  root.setAttribute('data-touch', prefs.touchMode);
  root.setAttribute('data-compact', prefs.compactCards ? 'true' : 'false');
}

export function saveDisplayPrefs(prefs: DisplayPrefs) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  applyDisplayPrefsToDOM(prefs);
  window.dispatchEvent(new CustomEvent<DisplayPrefs>(DISPLAY_PREFS_EVENT, { detail: prefs }));
}

export function playOrderChime() {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const gain1 = ctx.createGain();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(660, now);
    osc1.frequency.setValueAtTime(880, now + 0.12);
    gain1.gain.setValueAtTime(0.12, now);
    gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc1.connect(gain1);
    gain1.connect(ctx.destination);
    osc1.start(now);
    osc1.stop(now + 0.36);
  } catch {
    // Ignore autoplay / audio context restrictions
  }
}

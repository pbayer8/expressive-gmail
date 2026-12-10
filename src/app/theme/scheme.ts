import { DEFAULT_SEED, normalizeHex, themeToCssVars, type SchemeVariant } from './color';
import { googleVars } from './google-palette';

/** Where the app keeps its settings in extension storage; the site skins read the theme from it. */
export const SETTINGS_KEY = 'bg.settings.v1';

/** The settings that decide the colours. Gmail's app and every site skin (src/sites/) resolve them here. */
export interface ThemeChoice {
  themeMode: 'system' | 'light' | 'dark';
  themeSource: 'google' | 'dynamic';
  seed: string;
  variant: SchemeVariant;
  contrast: number;
}

export const DEFAULT_THEME: ThemeChoice = {
  themeMode: 'system',
  themeSource: 'google',
  seed: DEFAULT_SEED,
  variant: 'tonal-spot',
  contrast: 0,
};

const MODES = ['system', 'light', 'dark'] as const;
const VARIANTS = ['tonal-spot', 'vibrant', 'expressive', 'neutral'] as const;

/** The theme part of stored settings (`bg.settings.v1`), without loading the app's settings store. */
export function themeChoice(stored: unknown): ThemeChoice {
  const s = stored && typeof stored === 'object' ? (stored as Record<string, unknown>) : {};
  const pick = <T>(value: unknown, allowed: readonly T[], fallback: T) => (allowed.includes(value as T) ? (value as T) : fallback);
  return {
    themeMode: pick(s.themeMode, MODES, DEFAULT_THEME.themeMode),
    themeSource: s.themeSource === 'dynamic' ? 'dynamic' : 'google',
    seed: (typeof s.seed === 'string' && normalizeHex(s.seed)) || DEFAULT_THEME.seed,
    variant: pick(s.variant, VARIANTS, DEFAULT_THEME.variant),
    contrast: typeof s.contrast === 'number' && Number.isFinite(s.contrast) ? Math.max(-1, Math.min(1, s.contrast)) : 0,
  };
}

export const resolveDark = (mode: ThemeChoice['themeMode'], systemDark: boolean) => (mode === 'system' ? systemDark : mode === 'dark');

/** The `--md-sys-color-*` roles for one scheme of a theme. */
export function themeVars(theme: Omit<ThemeChoice, 'themeMode'>, dark: boolean): Record<string, string> {
  return theme.themeSource === 'google'
    ? googleVars(dark)
    : themeToCssVars({ seed: theme.seed, variant: theme.variant, dark, contrast: theme.contrast });
}

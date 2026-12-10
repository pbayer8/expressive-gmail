import { create } from 'zustand';
import { readKey, watchKey, writeKey } from '../app/state/storage';
import type { IconName } from '../app/ui/Icon';

/** A choice a site adds to the skins' sheet. Its value lands on `html[data-expressive-<key>]` for the site's CSS, and in `SiteContext.prefs` for its script. */
export interface SiteOption {
  key: string;
  title: string;
  description?: string;
  choices: { value: string; label: string; icon?: IconName }[];
  default: string;
}

/** Every site's choices, by site name, in extension storage beside the app's settings. */
export const SITE_PREFS_KEY = 'bg.sites.v1';
type AllPrefs = Record<string, Record<string, string>>;

/** Each option's stored value when it is still one of its choices, else its default. */
export function prefsFor(options: SiteOption[], stored: unknown): Record<string, string> {
  const own = stored && typeof stored === 'object' ? (stored as Record<string, unknown>) : {};
  return Object.fromEntries(options.map((o) => [o.key, o.choices.some((c) => c.value === own[o.key]) ? (own[o.key] as string) : o.default]));
}

const asAll = (v: unknown): AllPrefs => (v && typeof v === 'object' && !Array.isArray(v) ? (v as AllPrefs) : {});

export const useSitePrefs = create<{ all: AllPrefs; loaded: boolean }>(() => ({ all: {}, loaded: false }));

let started = false;
export function loadSitePrefs() {
  if (started) return;
  started = true;
  watchKey(SITE_PREFS_KEY, (v) => useSitePrefs.setState({ all: asAll(v), loaded: true }));
  void readKey(SITE_PREFS_KEY).then((v) => useSitePrefs.setState({ all: asAll(v), loaded: true }));
}

export function setSitePref(site: string, key: string, value: string) {
  const all = useSitePrefs.getState().all;
  const next = { ...all, [site]: { ...all[site], [key]: value } };
  useSitePrefs.setState({ all: next });
  void writeKey(SITE_PREFS_KEY, next).catch(() => undefined);
}

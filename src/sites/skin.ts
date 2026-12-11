import fontsCss from '../app/theme/fonts.css?inline';
import sysCss from '../app/theme/sys.css?inline';
import rolesCss from '../app/theme/roles.css?inline';
import { loadSettings, useSettingsStore } from '../app/state/settings';
import { crossfadeTheme } from '../app/theme/crossfade';
import { resolveDark, themeChoice, themeVars, type ThemeChoice } from '../app/theme/scheme';
import componentsCss from './components.css?inline';
import { loadSitePrefs, prefsFor, useSitePrefs, type SiteOption } from './prefs';

/**
 * A Google site restyled in place. The skin keeps the site's own app and data and changes how it looks, with the
 * tokens, surface roles, components and theme (Settings > Appearance) the Gmail app uses.
 */
export interface SiteSkin {
  /** Exact hostname. */
  host: string;
  /** Written to `html[data-expressive]`, so a skin's CSS can scope to it. */
  name: string;
  /** The site's name as people know it, for the sheet. */
  title: string;
  css: string;
  /** Elements whose own background shows the site's scheme, tried before body and html. The skin must not paint them. */
  schemeProbes?: string[];
  /**
   * The site's own scheme, for a site whose page background can't tell because it paints from the colour tokens the
   * skin sets (Calendar). Null when it can't say; the probes are read then.
   */
  siteDark?: (systemDark: boolean) => boolean | null;
  /** The site's own choices in the theme sheet. */
  options?: SiteOption[];
  /** Where the theme button goes in the site's top bar: before the first element matching `before`. */
  button?: { before: string };
  /** CSS that follows the theme or the site's choices, such as colours worked out from the scheme. Written with the colour roles. */
  themeCss?: (state: SiteState, vars: Record<string, string>) => string;
  /** Behaviour CSS can't do alone. Returns its cleanup. */
  enhance?: (ctx: SiteContext) => () => void;
}

export interface SiteState {
  theme: ThemeChoice;
  dark: boolean;
  prefs: Record<string, string>;
}

export interface SiteContext {
  state: () => SiteState;
  /** Called after the theme, scheme or a site choice changes. Returns the unsubscribe. */
  onChange: (fn: (state: SiteState) => void) => () => void;
}

/** The last theme, in the site's own storage, so the first paint doesn't wait for extension storage. */
const CACHE_KEY = 'expressive-gmail:theme';
/** The skin's own <style> elements, in order. */
export const SKIN_STYLE_IDS = ['expressive-tokens', 'expressive-colors', 'expressive-skin'];
const ATTR = 'data-expressive';
/** On body for the moment the skin reads the site's own background. */
export const PROBE_ATTR = 'data-expressive-probe';

/** Fonts are extension files; the CSS names them from the extension root, quoted or not once minified. */
export function skinFontsCss(base: string, css = fontsCss): string {
  return css.replace(/url\((['"]?)\/fonts\//g, (_, quote: string) => `url(${quote}${base.replace(/\/$/, '')}/fonts/`);
}

export function varsCss(vars: Record<string, string>): string {
  return `:root{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`;
}

/**
 * Google's GM3 components read their colours from --gm3-sys-color-* and its -rgb triplets, mostly with a fallback
 * and rarely defined at the root, so defining them there puts the theme in every GM3 component a site uses: the
 * Google bar, buttons, menus, dialogs and whatever the site built on them.
 */
export function gm3Css(vars: Record<string, string>): string {
  const decls: string[] = [];
  for (const [name, value] of Object.entries(vars)) {
    const role = /^--md-sys-color-(.+)$/.exec(name)?.[1];
    const hex = /^#([0-9a-f]{6})$/i.exec(value)?.[1];
    if (!role || !hex) continue;
    const n = parseInt(hex, 16);
    decls.push(`--gm3-sys-color-${role}:${value} !important`, `--gm3-sys-color-${role}-rgb:${n >> 16},${(n >> 8) & 255},${n & 255} !important`);
  }
  return decls.length ? `:root,:root body{${decls.join(';')}}` : '';
}

const RGB = /rgba?\(([^)]+)\)/;

/** Dark, light, or null for a transparent or unreadable colour. */
export function colorIsDark(value: string): boolean | null {
  const m = RGB.exec(value);
  if (!m) return null;
  const [r = 0, g = 0, b = 0, a = 1] = m[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
  if (a < 0.5) return null;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 128;
}

function readCache(): ThemeChoice | undefined {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? themeChoice(JSON.parse(raw)) : undefined;
  } catch {
    return undefined;
  }
}

function writeCache(theme: ThemeChoice) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(theme));
  } catch {
    // Storage blocked: the next load starts from the default theme.
  }
}

export function styleElement(id: string, css: string): HTMLStyleElement {
  const el = document.createElement('style');
  el.id = id;
  el.textContent = css;
  return el;
}

const sameTheme = (a: ThemeChoice, b: ThemeChoice) =>
  a.themeMode === b.themeMode && a.themeSource === b.themeSource && a.seed === b.seed && a.variant === b.variant && a.contrast === b.contrast;

/** Installs the skin and keeps it in step with the theme and the site's choices. Returns the cleanup. */
export function startSkin(site: SiteSkin, fontBase: string): () => void {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const tokens = styleElement('expressive-tokens', [skinFontsCss(fontBase), sysCss, rolesCss].join('\n'));
  const colors = styleElement('expressive-colors', '');
  const skin = styleElement('expressive-skin', [componentsCss, site.css].join('\n'));
  const ours = [tokens, colors, skin];
  const options = site.options ?? [];
  let state: SiteState = { theme: readCache() ?? themeChoice(undefined), dark: false, prefs: prefsFor(options, undefined) };
  let applied = '';
  const listeners = new Set<(s: SiteState) => void>();

  // Sites rebuild <head>; the skin goes last in the document so it follows the site's sheets.
  const mount = () => {
    const parent = document.head ?? root;
    if (ours.every((el, i) => el.parentNode === parent && (i ? el.previousSibling === ours[i - 1] : true)) && !skin.nextElementSibling) return;
    parent.append(...ours);
  };

  /**
   * The site's own scheme, from its own page background. The frame rule (components.css) lets go of a body marked
   * PROBE_ATTR, so the read restyles the body alone. Switching the skin's sheets off instead restyled the whole
   * page twice on every site change and restarted every transition from the site's own values.
   */
  const siteDark = (): boolean | null => {
    const own = site.siteDark?.(system.matches);
    if (own != null) return own;
    const body = document.body;
    const probes = [...(site.schemeProbes ?? []).map((s) => document.querySelector(s)), body, root];
    body.setAttribute(PROBE_ATTR, '');
    try {
      for (const el of probes) {
        const dark = el ? colorIsDark(getComputedStyle(el).backgroundColor) : null;
        if (dark !== null) return dark;
      }
      return null;
    } finally {
      body.removeAttribute(PROBE_ATTR);
    }
  };

  // "System" follows the OS, as Gmail does, whatever the site's own setting. The site's own scheme goes on
  // `html[data-site-scheme]`, so a sheet can adapt what the site drew for it (Keep's icons are images in its scheme).
  const apply = () => {
    const { theme } = state;
    const own = document.body ? siteDark() : null;
    const dark = resolveDark(theme.themeMode, system.matches);
    const key = `${JSON.stringify(theme)}|${dark}|${own}|${JSON.stringify(state.prefs)}`;
    if (key === applied) return;
    applied = key;
    state = { ...state, dark };
    if (own === null) delete root.dataset.siteScheme;
    else root.dataset.siteScheme = own ? 'dark' : 'light';
    const vars = themeVars(theme, dark);
    colors.textContent = varsCss(vars) + gm3Css(vars) + (site.themeCss?.(state, vars) ?? '');
    root.dataset.themeMode = dark ? 'dark' : 'light';
    root.dataset.themeSource = theme.themeSource;
    for (const o of options) root.setAttribute(`${ATTR}-${o.key}`, state.prefs[o.key]!);
    listeners.forEach((fn) => fn(state));
  };

  root.setAttribute(ATTR, site.name);
  mount();
  apply();

  let queued = false;
  let stopped = false;
  const schedule = () => {
    if (queued || stopped) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      // A frame queued before the cleanup must not put the skin back.
      if (stopped) return;
      mount();
      apply();
    });
  };
  // Theme classes land on html or body; new <style> tags land in head.
  const observer = new MutationObserver(schedule);
  const watch = () => {
    observer.observe(root, { attributes: true, attributeFilter: ['class', 'style'], childList: true });
    if (document.head) observer.observe(document.head, { childList: true });
    if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
  };
  watch();
  const cleanups: (() => void)[] = [];
  const onReady = () => {
    watch();
    schedule();
    const ctx: SiteContext = {
      state: () => state,
      onChange: (fn) => {
        listeners.add(fn);
        return () => listeners.delete(fn);
      },
    };
    if (site.enhance) cleanups.push(site.enhance(ctx));
    if (site.button)
      void import('./ui/mount').then(({ mountSiteUi }) => {
        if (!stopped) cleanups.push(mountSiteUi(site));
      });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady, { once: true });
  else onReady();
  // The OS switching light and dark recolours a "System" theme at once, under the same cross-fade as a theme change.
  const onSystem = () => {
    if (stopped) return;
    if (state.theme.themeMode === 'system') crossfadeTheme(apply);
    else schedule();
  };
  system.addEventListener('change', onSystem);

  // The theme is the Gmail app's own settings store, so a change here or in Gmail shows in both, live.
  // A change made in this tab already renders under its cross-fade; one from another tab starts its own.
  const unsubTheme = useSettingsStore.subscribe((s) => {
    const theme = themeChoice(s.settings);
    if (sameTheme(theme, state.theme)) return;
    state = { ...state, theme };
    writeCache(theme);
    crossfadeTheme(apply);
  });
  void loadSettings();
  loadSitePrefs();
  const unsubPrefs = useSitePrefs.subscribe((s, prev) => {
    const prefs = prefsFor(options, s.all[site.name]);
    if (JSON.stringify(prefs) === JSON.stringify(state.prefs)) return;
    state = { ...state, prefs };
    // A change of choice (Keep's note colours) recolours the page like a theme change, so it cross-fades the same way.
    // The stored choices arriving at load just apply.
    if (prev.loaded) crossfadeTheme(apply);
    else apply();
  });

  return () => {
    stopped = true;
    observer.disconnect();
    unsubTheme();
    unsubPrefs();
    cleanups.forEach((fn) => fn());
    listeners.clear();
    document.removeEventListener('DOMContentLoaded', onReady);
    system.removeEventListener('change', onSystem);
    for (const el of ours) el.remove();
    root.removeAttribute(ATTR);
    for (const o of options) root.removeAttribute(`${ATTR}-${o.key}`);
    delete root.dataset.themeMode;
    delete root.dataset.themeSource;
    delete root.dataset.siteScheme;
  };
}

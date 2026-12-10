import fontsCss from '../app/theme/fonts.css?inline';
import sysCss from '../app/theme/sys.css?inline';
import rolesCss from '../app/theme/roles.css?inline';
import { resolveDark, SETTINGS_KEY, themeChoice, themeVars, type ThemeChoice } from '../app/theme/scheme';
import componentsCss from './components.css?inline';

/**
 * A Google site restyled in place. The skin keeps the site's own app and data and changes only how it looks,
 * with the tokens, surface roles and theme (Settings > Appearance) the Gmail app uses.
 */
export interface SiteSkin {
  /** Exact hostname. */
  host: string;
  /** Written to `html[data-expressive]`, so a skin's CSS can scope to it. */
  name: string;
  css: string;
  /** Elements whose own background shows the site's scheme, tried before body and html. */
  schemeProbes?: string[];
}

/** The last theme, in the site's own storage, so the first paint doesn't wait for extension storage. */
const CACHE_KEY = 'expressive-gmail:theme';
const ATTR = 'data-expressive';

/** Fonts are extension files; the CSS names them from the extension root, quoted or not once minified. */
export function skinFontsCss(base: string, css = fontsCss): string {
  return css.replace(/url\((['"]?)\/fonts\//g, (_, quote: string) => `url(${quote}${base.replace(/\/$/, '')}/fonts/`);
}

export function varsCss(vars: Record<string, string>): string {
  return `:root{${Object.entries(vars)
    .map(([k, v]) => `${k}:${v}`)
    .join(';')}}`;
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

function styleElement(id: string, css: string): HTMLStyleElement {
  const el = document.createElement('style');
  el.id = id;
  el.textContent = css;
  return el;
}

/** Installs the skin and keeps it in step with the theme. Returns the cleanup. */
export function startSkin(site: SiteSkin, fontBase: string): () => void {
  const root = document.documentElement;
  const system = matchMedia('(prefers-color-scheme: dark)');
  const tokens = styleElement('expressive-tokens', [skinFontsCss(fontBase), sysCss, rolesCss].join('\n'));
  const colors = styleElement('expressive-colors', '');
  const skin = styleElement('expressive-skin', [componentsCss, site.css].join('\n'));
  const ours = [tokens, colors, skin];
  let theme = readCache() ?? themeChoice(undefined);
  let applied = '';

  // Sites rebuild <head>; the skin goes last in the document so it follows the site's sheets.
  const mount = () => {
    const parent = document.head ?? root;
    if (ours.every((el, i) => el.parentNode === parent && (i ? el.previousSibling === ours[i - 1] : true)) && !skin.nextElementSibling) return;
    parent.append(...ours);
  };

  /** The site's own scheme, read with the skin switched off for one synchronous read. */
  const siteDark = (): boolean | null => {
    const probes = [...(site.schemeProbes ?? []).map((s) => document.querySelector(s)), document.body, root];
    for (const el of ours) el.disabled = true;
    try {
      for (const el of probes) {
        const dark = el ? colorIsDark(getComputedStyle(el).backgroundColor) : null;
        if (dark !== null) return dark;
      }
      return null;
    } finally {
      for (const el of ours) el.disabled = false;
    }
  };

  // "System" follows the site, so the skin matches whatever the site draws itself (its own icons and pictures).
  const apply = () => {
    const dark = resolveDark(theme.themeMode, (theme.themeMode === 'system' && document.body ? siteDark() : null) ?? system.matches);
    const key = `${JSON.stringify(theme)}|${dark}`;
    if (key === applied) return;
    applied = key;
    colors.textContent = varsCss(themeVars(theme, dark));
    root.dataset.themeMode = dark ? 'dark' : 'light';
    root.dataset.themeSource = theme.themeSource;
  };

  root.setAttribute(ATTR, site.name);
  mount();
  apply();

  let queued = false;
  const schedule = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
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
  const onReady = () => {
    watch();
    schedule();
  };
  document.addEventListener('DOMContentLoaded', onReady, { once: true });
  system.addEventListener('change', schedule);

  const onSettings = (stored: unknown) => {
    theme = themeChoice(stored);
    writeCache(theme);
    apply();
  };
  void browser.storage.local
    .get(SETTINGS_KEY)
    .then((got) => onSettings(got[SETTINGS_KEY]))
    .catch(() => undefined);
  const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === 'local' && SETTINGS_KEY in changes) onSettings(changes[SETTINGS_KEY]!.newValue);
  };
  browser.storage.onChanged.addListener(onChanged);

  return () => {
    observer.disconnect();
    document.removeEventListener('DOMContentLoaded', onReady);
    system.removeEventListener('change', schedule);
    browser.storage.onChanged.removeListener(onChanged);
    for (const el of ours) el.remove();
    root.removeAttribute(ATTR);
    delete root.dataset.themeMode;
    delete root.dataset.themeSource;
  };
}

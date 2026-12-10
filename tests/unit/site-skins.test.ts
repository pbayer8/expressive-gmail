import { fakeBrowser } from 'wxt/testing/fake-browser';
import { googleVars } from '../../src/app/theme/google-palette';
import { DEFAULT_THEME, SETTINGS_KEY, themeChoice, themeVars } from '../../src/app/theme/scheme';
import { siteFor } from '../../src/sites';
import { SKIN_HOSTS, SKIN_MATCHES } from '../../src/sites/hosts';
import { colorIsDark, skinFontsCss, startSkin, varsCss } from '../../src/sites/skin';

const settle = () => new Promise((r) => setTimeout(r, 0));

function stubSystemDark(dark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('dark') ? dark : false,
    addEventListener() {},
    removeEventListener() {},
  }));
}

describe('theme choice from stored settings', () => {
  it('falls back to the default theme for nothing or junk', () => {
    expect(themeChoice(undefined)).toEqual(DEFAULT_THEME);
    expect(themeChoice({ themeMode: 'sepia', themeSource: 7, seed: 'blue', variant: 'loud', contrast: Infinity })).toEqual(DEFAULT_THEME);
  });

  it('keeps a valid theme, normalizing the seed and clamping contrast', () => {
    expect(themeChoice({ themeMode: 'dark', themeSource: 'dynamic', seed: '#ABC', variant: 'vibrant', contrast: 4, density: 'compact' })).toEqual({
      themeMode: 'dark',
      themeSource: 'dynamic',
      seed: '#aabbcc',
      variant: 'vibrant',
      contrast: 1,
    });
  });

  it('resolves the same roles the app paints with', () => {
    expect(themeVars(DEFAULT_THEME, true)).toEqual(googleVars(true));
    const dynamic = themeVars({ ...DEFAULT_THEME, themeSource: 'dynamic', seed: '#6750a4' }, false);
    expect(dynamic['--md-sys-color-primary']).toMatch(/^#[0-9a-f]{6}$/);
    expect(dynamic['--md-sys-color-primary']).not.toBe(googleVars(false)['--md-sys-color-primary']);
  });
});

describe('site skin helpers', () => {
  it('points the bundled fonts at the extension', () => {
    const css = skinFontsCss('chrome-extension://abc/');
    expect(css).toContain("url('chrome-extension://abc/fonts/google-sans-flex-latin.woff2')");
    expect(css).not.toMatch(/url\('\/fonts/);
  });

  it('points minified, unquoted font URLs at the extension too', () => {
    expect(skinFontsCss('chrome-extension://abc', '@font-face{src:url(/fonts/a.woff2)}')).toBe('@font-face{src:url(chrome-extension://abc/fonts/a.woff2)}');
  });

  it('reads a page colour as dark, light or unknown', () => {
    expect(colorIsDark('rgb(32, 33, 36)')).toBe(true);
    expect(colorIsDark('rgb(255, 255, 255)')).toBe(false);
    expect(colorIsDark('rgba(0, 0, 0, 0)')).toBeNull();
    expect(colorIsDark('transparent')).toBeNull();
  });

  it('writes roles as one root rule', () => {
    expect(varsCss({ '--a': '#fff', '--b': '#000' })).toBe(':root{--a:#fff;--b:#000}');
  });

  it('has a skin for every host it matches, and only those', () => {
    expect(SKIN_MATCHES).toEqual(SKIN_HOSTS.map((h) => `https://${h}/*`));
    for (const host of SKIN_HOSTS) expect(siteFor(host)?.css).toMatch(/\[data-expressive='[a-z]+'\]/);
    expect(siteFor('mail.google.com')).toBeUndefined();
  });
});

describe('startSkin', () => {
  const site = { host: 'keep.google.com', name: 'keep', css: '.note{color:red}' };
  let stop: (() => void) | undefined;

  beforeEach(() => {
    fakeBrowser.reset();
    localStorage.clear();
    stubSystemDark(false);
  });
  afterEach(() => {
    stop?.();
    stop = undefined;
    vi.unstubAllGlobals();
  });

  const colors = () => document.getElementById('expressive-colors')!.textContent!;

  it('installs tokens, colours and the site sheet, then removes them all', () => {
    stop = startSkin(site, 'chrome-extension://abc/');
    const root = document.documentElement;
    expect(root.dataset.expressive).toBe('keep');
    expect(root.dataset.themeMode).toBe('light');
    expect(document.getElementById('expressive-tokens')!.textContent).toContain('--md-sys-shape-corner-full');
    expect(document.getElementById('expressive-tokens')!.textContent).toContain('--app-frame');
    expect(document.getElementById('expressive-skin')!.textContent).toContain('.note{color:red}');
    expect(colors()).toBe(varsCss(googleVars(false)));
    stop();
    stop = undefined;
    expect(document.querySelector('[id^="expressive-"]')).toBeNull();
    expect(root.dataset.expressive).toBeUndefined();
  });

  it('follows the theme from Settings, live', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { themeMode: 'dark' } });
    stop = startSkin(site, 'chrome-extension://abc/');
    await settle();
    expect(document.documentElement.dataset.themeMode).toBe('dark');
    expect(colors()).toBe(varsCss(googleVars(true)));

    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { themeMode: 'light', themeSource: 'dynamic', seed: '#386a20' } });
    await settle();
    expect(document.documentElement.dataset.themeSource).toBe('dynamic');
    expect(colors()).toBe(varsCss(themeVars({ ...DEFAULT_THEME, themeSource: 'dynamic', seed: '#386a20' }, false)));
    // Cached for the next load's first paint.
    expect(JSON.parse(localStorage.getItem('expressive-gmail:theme')!).seed).toBe('#386a20');
  });

  it('in system mode, follows the site’s own dark scheme over the OS', () => {
    document.body.style.backgroundColor = 'rgb(32, 33, 36)';
    try {
      stop = startSkin(site, 'chrome-extension://abc/');
      expect(document.documentElement.dataset.themeMode).toBe('dark');
    } finally {
      document.body.style.backgroundColor = '';
    }
  });
});

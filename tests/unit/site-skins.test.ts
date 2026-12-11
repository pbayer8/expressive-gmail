import { fakeBrowser } from 'wxt/testing/fake-browser';
import { DEFAULT_SETTINGS, useSettingsStore } from '../../src/app/state/settings';
import { googleVars } from '../../src/app/theme/google-palette';
import { DEFAULT_THEME, SETTINGS_KEY, themeChoice, themeVars } from '../../src/app/theme/scheme';
import { Hct, argbFromHex } from '@material/material-color-utilities';
import { siteFor } from '../../src/sites';
import { KEEP_COLORS, noteColorsCss, noteTones } from '../../src/sites/keep/notes';
import { cornerFrames } from '../../src/sites/keep/zoom';
import { unrollSide } from '../../src/sites/keep/menus';
import { filterGlyphs } from '../../src/sites/keep/search';
import { prefsFor, setSitePref, useSitePrefs } from '../../src/sites/prefs';
import { SKIN_HOSTS, SKIN_MATCHES } from '../../src/sites/hosts';
import { isControlName } from '../../src/sites/capture';
import { siteEnabledKey, whileSiteEnabled } from '../../src/sites/enabled';
import { PROBE_ATTR, SKIN_STYLE_IDS, colorIsDark, gm3Css, skinFontsCss, startSkin, varsCss } from '../../src/sites/skin';

// Not vi.stubGlobal: unstubbing all globals would also remove the fake `browser` WXT installs.
const realMatchMedia = window.matchMedia;
function stubSystemDark(dark: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('dark') ? dark : false,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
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

  it('gives Google’s GM3 colour tokens the theme’s roles, with the rgb triplets its state layers read', () => {
    const css = gm3Css({ '--md-sys-color-primary': '#0b57d0', '--md-sys-color-on-surface': '#1F1F1F', '--other': '#fff', '--md-sys-color-odd': 'red' });
    expect(css).toBe(
      ':root,:root body{--gm3-sys-color-primary:#0b57d0 !important;--gm3-sys-color-primary-rgb:11,87,208 !important;' +
        '--gm3-sys-color-on-surface:#1F1F1F !important;--gm3-sys-color-on-surface-rgb:31,31,31 !important}',
    );
    expect(gm3Css({})).toBe('');
    // Every role the theme writes reaches GM3.
    expect(gm3Css(googleVars(false)).match(/--gm3-sys-color-[a-z-]+(?<!-rgb):/g)?.length).toBe(Object.keys(googleVars(false)).length);
  });

  it('captures control names but never an item’s label', () => {
    for (const name of ['Settings menu', 'Search', 'Main menu', 'Create']) expect(isControlName(name)).toBe(true);
    for (const item of ['10am to 11am, Dentist, Accepted', 'Thursday, December 10', 'Today 4', 'a@example.com', 'A note title that runs on and on'])
      expect(isControlName(item)).toBe(false);
  });

  it('has a skin for every host it matches, and only those', () => {
    expect(SKIN_MATCHES).toEqual(SKIN_HOSTS.map((h) => `https://${h}/*`));
    for (const host of SKIN_HOSTS) expect(siteFor(host)?.css).toMatch(/\[data-expressive='[a-z]+'\]/);
    expect(siteFor('mail.google.com')).toBeUndefined();
  });
});

describe('startSkin', () => {
  // The colours sheet: the theme's roles, then the same roles as Google's GM3 tokens.
  const rolesCss = (vars: Record<string, string>) => varsCss(vars) + gm3Css(vars);

  const site = { host: 'keep.google.com', name: 'keep', title: 'Keep', css: '.note{color:red}' };
  let stop: (() => void) | undefined;

  // Cleared, not reset: a reset drops the storage listener the app wires once per page.
  beforeEach(async () => {
    await fakeBrowser.storage.local.clear();
    localStorage.clear();
    stubSystemDark(false);
  });
  // The settings store is one per page; let each test's load land before the next starts.
  afterEach(async () => {
    await vi.waitFor(() => expect(useSettingsStore.getState().loaded).toBe(true));
    stop?.();
    stop = undefined;
    useSettingsStore.setState({ settings: DEFAULT_SETTINGS, loaded: false });
    useSitePrefs.setState({ all: {} });
    window.matchMedia = realMatchMedia;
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
    expect(colors()).toBe(rolesCss(googleVars(false)));
    stop();
    stop = undefined;
    expect(document.querySelector('[id^="expressive-"]')).toBeNull();
    expect(root.dataset.expressive).toBeUndefined();
  });

  it('follows the theme from Settings, live', async () => {
    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { themeMode: 'dark' } });
    stop = startSkin(site, 'chrome-extension://abc/');
    await vi.waitFor(() => expect(document.documentElement.dataset.themeMode).toBe('dark'));
    expect(colors()).toBe(rolesCss(googleVars(true)));

    await fakeBrowser.storage.local.set({ [SETTINGS_KEY]: { themeMode: 'light', themeSource: 'dynamic', seed: '#386a20' } });
    await vi.waitFor(() => expect(document.documentElement.dataset.themeSource).toBe('dynamic'));
    expect(colors()).toBe(rolesCss(themeVars({ ...DEFAULT_THEME, themeSource: 'dynamic', seed: '#386a20' }, false)));
    // Cached for the next load's first paint.
    expect(JSON.parse(localStorage.getItem('expressive-gmail:theme')!).seed).toBe('#386a20');
  });

  it('a frame queued before the cleanup does not put the skin back', async () => {
    stop = startSkin(site, 'chrome-extension://abc/');
    document.body.className = 'changed';
    stop();
    stop = undefined;
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    expect(document.querySelector('[id^="expressive-"]')).toBeNull();
    document.body.className = '';
  });

  it('adds the site’s theme CSS after the roles, and redoes it when a site choice changes', async () => {
    const options = [{ key: 'notes', title: 'Note colors', choices: [{ value: 'tonal', label: 'Match theme' }, { value: 'keep', label: 'Keep’s' }], default: 'tonal' }];
    const themeCss = vi.fn(({ dark, prefs }: { dark: boolean; prefs: Record<string, string> }, vars: Record<string, string>) =>
      prefs.notes === 'tonal' ? `.n{--p:${vars['--md-sys-color-primary']};--d:${dark}}` : '',
    );
    stop = startSkin({ ...site, options, themeCss }, 'chrome-extension://abc/');
    expect(colors()).toBe(rolesCss(googleVars(false)) + `.n{--p:${googleVars(false)['--md-sys-color-primary']};--d:false}`);
    expect(document.documentElement.getAttribute('data-expressive-notes')).toBe('tonal');

    setSitePref('keep', 'notes', 'keep');
    await vi.waitFor(() => expect(document.documentElement.getAttribute('data-expressive-notes')).toBe('keep'));
    expect(colors()).toBe(rolesCss(googleVars(false)));
  });

  it('in system mode, follows the OS whatever the site’s own scheme, and marks the site’s', () => {
    document.body.style.backgroundColor = 'rgb(32, 33, 36)';
    try {
      stop = startSkin(site, 'chrome-extension://abc/');
      expect(document.documentElement.dataset.themeMode).toBe('light');
      expect(document.documentElement.dataset.siteScheme).toBe('dark');
    } finally {
      document.body.style.backgroundColor = '';
    }
  });

  it('follows the OS switching light and dark, live', () => {
    let dark = false;
    const changes = new Set<() => void>();
    window.matchMedia = ((query: string) => ({
      get matches() {
        return query.includes('dark') && dark;
      },
      addEventListener: (_: string, fn: () => void) => changes.add(fn),
      removeEventListener: (_: string, fn: () => void) => changes.delete(fn),
    })) as unknown as typeof window.matchMedia;
    stop = startSkin(site, 'chrome-extension://abc/');
    expect(document.documentElement.dataset.themeMode).toBe('light');
    dark = true;
    changes.forEach((fn) => fn());
    expect(document.documentElement.dataset.themeMode).toBe('dark');
    expect(colors()).toBe(rolesCss(googleVars(true)));
    stop();
    stop = undefined;
    expect(changes.size).toBe(0);
  });

  it('takes the site’s own scheme from the skin when its page paints from the skin’s tokens', () => {
    const siteDark = vi.fn(() => true);
    stop = startSkin({ ...site, siteDark }, 'chrome-extension://abc/');
    expect(siteDark).toHaveBeenCalledWith(false);
    expect(document.documentElement.dataset.siteScheme).toBe('dark');
    expect(document.documentElement.dataset.themeMode).toBe('light');
  });

  it('reads the site’s scheme from the body alone, with its own sheets left on', () => {
    const seen: { probe: boolean; sheetsOn: boolean }[] = [];
    const read = window.getComputedStyle.bind(window);
    const spy = vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      seen.push({
        probe: document.body.hasAttribute(PROBE_ATTR),
        sheetsOn: SKIN_STYLE_IDS.every((id) => (document.getElementById(id) as HTMLStyleElement | null)?.disabled === false),
      });
      return read(el, pseudo);
    });
    try {
      stop = startSkin(site, 'chrome-extension://abc/');
      expect(seen.length).toBeGreaterThan(0);
      expect(seen.every((s) => s.probe && s.sheetsOn)).toBe(true);
      expect(document.body.hasAttribute(PROBE_ATTR)).toBe(false);
    } finally {
      spy.mockRestore();
    }
  });
});

describe('Calendar', () => {
  it('reads Calendar’s own scheme from its body', () => {
    const calendar = siteFor('calendar.google.com')!;
    const body = document.body;
    try {
      body.className = 'DO879e';
      expect(calendar.siteDark!(true)).toBe(false);
      body.className = 'DO879e CcsDpe';
      expect(calendar.siteDark!(false)).toBe(true);
      body.className = 'DO879e PC2yOb';
      expect(calendar.siteDark!(true)).toBe(true);
      expect(calendar.siteDark!(false)).toBe(false);
      body.className = '';
      expect(calendar.siteDark!(true)).toBeNull();
    } finally {
      body.className = '';
    }
  });
});

describe('site choices', () => {
  const options = [{ key: 'notes', title: 'Note colors', choices: [{ value: 'tonal', label: 'Match theme' }, { value: 'keep', label: 'Keep’s' }], default: 'tonal' }];

  it('keeps a stored choice that still exists and defaults the rest', () => {
    expect(prefsFor(options, undefined)).toEqual({ notes: 'tonal' });
    expect(prefsFor(options, { notes: 'keep', stale: 'x' })).toEqual({ notes: 'keep' });
    expect(prefsFor(options, { notes: 'gone' })).toEqual({ notes: 'tonal' });
  });
});

describe('Keep note colors', () => {
  it('writes tones for each of Keep’s colour classes', () => {
    const css = noteColorsCss('#0b57d0', false);
    const coral = noteTones(KEEP_COLORS[0]!, '#0b57d0', false);
    expect(css).toContain(`.oq6NAc-h1U9Be-hxXJme{--note-bg:${coral.bg};--note-fg:${coral.fg};`);
    expect(css.match(/-h1U9Be-hxXJme\{/g)).toHaveLength(KEEP_COLORS.length);
    expect(new Set(KEEP_COLORS.map((c) => c.code)).size).toBe(KEEP_COLORS.length);
  });

  it('gives each colour light and dark container tones with readable text', () => {
    const tone = (hex: string) => Hct.fromInt(argbFromHex(hex)).tone;
    for (const color of KEEP_COLORS) {
      const light = noteTones(color, '#0b57d0', false);
      const dark = noteTones(color, '#a8c7fa', true);
      expect(tone(light.bg) - tone(light.fg)).toBeGreaterThan(70);
      expect(tone(dark.fg) - tone(dark.bg)).toBeGreaterThan(55);
    }
  });
});

describe('Keep note zoom', () => {
  const rx = (frames: Keyframe[] | null) => frames?.map((f) => f['--keep-open-rx']);

  it('holds the drawn corner at the card’s while the open note is scaled down, then lands on its own', () => {
    // Opening: from 0.4 x 0.5 of the open note's size to full size.
    const opening = cornerFrames([{ offset: 0, scale: [0.4, 0.5] }, { offset: 1, scale: [1, 1] }], 20, 28);
    expect(opening?.[0]).toEqual({ '--keep-open-rx': '50px', '--keep-open-ry': '40px', offset: 0 });
    expect(opening?.at(-1)).toEqual({ '--keep-open-rx': '28px', '--keep-open-ry': '28px', offset: 1 });
    // Halfway, the drawn corner is halfway between the card's and the open note's (24), divided by the scale.
    const half = opening?.find((f) => f.offset === 0.5);
    expect(half).toMatchObject({ '--keep-open-rx': '34.29px', '--keep-open-ry': '32px' });
    // Closing runs the other way.
    expect(rx(cornerFrames([{ offset: 0, scale: [1, 1] }, { offset: 1, scale: [0.5, 0.5] }], 20, 28))?.at(-1)).toBe('40px');
  });

  it('leaves a move with no zoom alone', () => {
    expect(cornerFrames([{ offset: 0, scale: [1, 1] }, { offset: 1, scale: [1, 1] }], 20, 28)).toBeNull();
    expect(cornerFrames([{ offset: 0, scale: [0, 0] }, { offset: 1, scale: [1, 1] }], 20, 28)).toBeNull();
  });
});

describe('Keep menu unroll', () => {
  it('unrolls up only for a menu that landed above the press that opened it', () => {
    expect(unrollSide({ top: 100, bottom: 400 }, 80)).toBe('down');
    expect(unrollSide({ top: 300, bottom: 600 }, 610)).toBe('up');
    // Over the button, or opened with nothing to go by: from the top.
    expect(unrollSide({ top: 100, bottom: 400 }, 200)).toBe('down');
    expect(unrollSide({ top: 300, bottom: 600 }, null)).toBe('down');
  });
});

describe('Keep search filters', () => {
  afterEach(() => document.body.replaceChildren());

  it('hands each filter icon’s image to the sheet, leaves photos alone, and follows tiles Keep adds later', async () => {
    const tile = (section: string, inline = '') =>
      `<div class="x5ghY-MJoBVe-b0t70b ${section}"><div class="x5ghY-MJoBVe-yOOK0"><div class="x5ghY-MJoBVe-yOOK0-haAclf"><div class="x5ghY-MJoBVe-yOOK0-Bz112c" style="${inline}"></div></div></div></div>`;
    const icon = 'url("data:image/svg+xml;base64,PHN2Zy8+")';
    document.body.innerHTML = `<style>.x5ghY-MJoBVe-yOOK0-Bz112c { background-image: ${icon} }</style><div class="x5ghY-MJoBVe-sKfxWe">${tile('eNQpWc')}${tile('GEUYHe', 'background-image: url(photo.jpg)')}${tile('J5uZjd')}</div>`;
    const stop = filterGlyphs();
    const icons = [...document.querySelectorAll<HTMLElement>('.x5ghY-MJoBVe-yOOK0-Bz112c')];
    expect(icons.map((el) => el.style.getPropertyValue('--expressive-glyph'))).toEqual([icon, '', '']);

    const page = document.querySelector('.x5ghY-MJoBVe-sKfxWe')!;
    page.insertAdjacentHTML('beforeend', tile('mdiTk'));
    const added = page.lastElementChild!.querySelector<HTMLElement>('.x5ghY-MJoBVe-yOOK0-Bz112c')!;
    await vi.waitFor(() => expect(added.style.getPropertyValue('--expressive-glyph')).toBe(icon));

    stop();
    expect(icons[0].style.getPropertyValue('--expressive-glyph')).toBe('');
  });
});

describe('switching a skin off and on', () => {
  beforeEach(() => {
    fakeBrowser.reset();
    localStorage.clear();
  });

  it('runs the skin while it is on, follows the popup live, and stops on cleanup', async () => {
    const stop = vi.fn();
    const start = vi.fn(() => stop);
    const cleanup = whileSiteEnabled('calendar', start);
    // On by default, at once, before storage answers.
    expect(start).toHaveBeenCalledTimes(1);
    await browser.storage.local.set({ [siteEnabledKey('calendar')]: false });
    await vi.waitFor(() => expect(stop).toHaveBeenCalledTimes(1));
    await browser.storage.local.set({ [siteEnabledKey('calendar')]: true });
    await vi.waitFor(() => expect(start).toHaveBeenCalledTimes(2));
    // Another site's switch is not this one's.
    await browser.storage.local.set({ [siteEnabledKey('keep')]: false });
    cleanup();
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('starts a switched-off site off, with no flash before storage answers', async () => {
    await browser.storage.local.set({ [siteEnabledKey('keep')]: false });
    const first = whileSiteEnabled('keep', () => () => undefined);
    await vi.waitFor(() => expect(localStorage.getItem('expressive.enabled')).toBe('0'));
    first();
    const start = vi.fn(() => () => undefined);
    const cleanup = whileSiteEnabled('keep', start);
    await new Promise((r) => setTimeout(r, 10));
    expect(start).not.toHaveBeenCalled();
    cleanup();
  });
});

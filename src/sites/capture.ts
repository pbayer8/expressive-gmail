/**
 * Dev tool, only in builds made with VITE_SKIN_CAPTURE=1: records a site's structure so a skin can be written
 * against the live page when no browser automation can reach it. Each distinct state of the page (a dialog or menu
 * open, a theme class, the sidebar's width) is saved once to extension storage as gzip+base64 under
 * `bg.capture.<name>.<n>`, with the site's stylesheets under `bg.capture.<name>.css`; Alt+Shift+C records the page
 * as it is. Tags, classes, roles, control names, sizes and a few computed styles only: no text, no item labels, no
 * input values, no image sources.
 */

const STYLE_PROPS = [
  'display',
  'position',
  'backgroundColor',
  'color',
  'borderRadius',
  'boxShadow',
  'borderTop',
  'padding',
  'margin',
  'overflowY',
  'zIndex',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'transform',
] as const;
const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'path', 'g', 'defs', 'use', 'circle', 'rect', 'polygon']);
const LABELLED = '[role=button],button,[role=tab],[role=menuitem],[role=menuitemcheckbox],[role=checkbox],[role=dialog],[role=menu],[role=toolbar],[role=search],[role=navigation],[role=main],a';
const MAX_NODES = 6000;

/** A short control name: no digits, commas or sentences, so no dates, times or item titles. */
export const isControlName = (label: string) => label.length <= 32 && label.split(/\s+/).length <= 4 && !/[\d,.:;!?@]/.test(label);

function describe(el: Element, depth: number, out: string[], parentStyle?: CSSStyleDeclaration) {
  if (out.length >= MAX_NODES || SKIP.has(el.tagName)) return;
  const r = el.getBoundingClientRect();
  if (r.width === 0 && r.height === 0 && depth > 3 && el.children.length === 0) return;
  const cs = getComputedStyle(el);
  const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).join('.') : '';
  const attrs: string[] = [];
  for (const name of ['role', 'aria-selected', 'aria-checked', 'aria-expanded', 'aria-hidden', 'contenteditable', 'tabindex', 'id']) {
    const v = el.getAttribute(name);
    if (v !== null) attrs.push(`${name}=${v.slice(0, 24)}`);
  }
  // data-* attributes that read as page state, which sites key their CSS on: enums (data-viewfamily="EVENT") and
  // flags (data-expanded="true"). Ids, numbers and words, which could be content, are left out.
  for (const { name, value } of el.attributes)
    if (name.startsWith('data-') && /^(?:[A-Z][A-Z_]{0,23}|true|false)$/.test(value)) attrs.push(`${name}=${value}`);
  // Control names only ("Settings menu"): an item's label can carry its content (an event's title and time).
  const label = el.matches(LABELLED) ? el.getAttribute('aria-label') : null;
  if (label && isControlName(label)) attrs.push(`label="${label}"`);
  const inline = el.getAttribute('style');
  if (inline) attrs.push(`style="${inline.replace(/url\([^)]*\)/g, 'url()').slice(0, 120)}"`);
  const styles: string[] = [];
  for (const p of STYLE_PROPS) {
    const v = cs[p];
    if (!v || v === 'none' || v === 'normal' || v === 'auto' || v === '0px' || v === 'rgba(0, 0, 0, 0)' || v === 'static' || v === 'visible') continue;
    if (parentStyle && ['color', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight'].includes(p) && parentStyle[p] === v) continue;
    styles.push(`${p}:${v.length > 90 ? v.slice(0, 90) + '…' : v}`);
  }
  out.push(
    `${'  '.repeat(depth)}${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}${attrs.length ? ' [' + attrs.join(' ') + ']' : ''} @${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}${styles.length ? ' {' + styles.join('; ') + '}' : ''}`,
  );
  let n = 0;
  for (const child of el.children) {
    if (++n > 40) {
      out.push(`${'  '.repeat(depth + 1)}… ${el.children.length - 40} more`);
      break;
    }
    describe(child, depth + 1, out, cs);
  }
}

async function pack(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const shown = (el: Element) => {
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.opacity !== '0';
};
const visible = (sel: string) => [...document.querySelectorAll(sel)].filter(shown).length;

/** Open dialogs, menus, popups and tooltips, outermost only, so a large page can't push them past MAX_NODES. */
function openLayers(): Element[] {
  const found = [
    ...new Set([
      ...document.querySelectorAll('[role=dialog],[role=alertdialog],[role=menu],[role=listbox],[role=tooltip]'),
      ...[...(document.body?.children ?? [])].filter((el) => ['fixed', 'absolute'].includes(getComputedStyle(el).position)),
    ]),
  ].filter((el) => el.id !== 'expressive-ui' && shown(el));
  return found.filter((el) => !found.some((other) => other !== el && other.contains(el)));
}

/** Every sheet but ours: inline ones, linked ones the page may read, and the rest fetched by URL where CORS allows. */
async function siteCss(ours: string[]): Promise<string> {
  const sheets = [...document.styleSheets].filter(
    (sheet) => !(sheet.ownerNode instanceof Element && (ours.includes(sheet.ownerNode.id) || sheet.ownerNode.closest('#expressive-ui'))),
  );
  const parts = await Promise.all(
    sheets.map(async (sheet) => {
      const label = `/* ---- ${sheet.href ?? 'inline'} */`;
      try {
        return `${label}\n${[...sheet.cssRules].map((r) => r.cssText).join('\n')}`;
      } catch {
        if (!sheet.href) return `${label} unreadable`;
        try {
          return `${label}\n${await (await fetch(sheet.href)).text()}`;
        } catch {
          return `${label} unreadable`;
        }
      }
    }),
  );
  return parts.join('\n');
}

export function startCapture(name: string, ours: string[]): () => void {
  const seen = new Set<string>();
  // This page load's records (at most 40), numbered on from earlier loads so a reload overwrites nothing.
  let count = 0;
  const prefix = `bg.capture.${name}.`;
  const firstIndex = browser.storage.local.get(null).then(
    (all) =>
      Math.max(
        -1,
        ...Object.keys(all)
          .filter((k) => k.startsWith(prefix))
          .map((k) => Number(k.slice(prefix.length)))
          .filter(Number.isInteger),
      ) + 1,
  );
  let timer = 0;
  // Popups in Google's Closure apps are body children shown and hidden with inline display, so the signature
  // names the visible ones (first class) along with whatever is expanded.
  const overlays = () =>
    [...(document.body?.children ?? [])]
      .filter((el) => el.id !== 'expressive-ui' && ['fixed', 'absolute'].includes(getComputedStyle(el).position) && shown(el))
      .map((el) => (typeof el.className === 'string' ? el.className.split(/\s+/)[0] : el.tagName) || el.tagName)
      .sort()
      .join(',');
  const signature = () =>
    [
      `dialogs=${visible('[role=dialog]')}`,
      `menus=${visible('[role=menu],[role=listbox]')}`,
      `overlays=${overlays()}`,
      `expanded=${[...document.querySelectorAll('[aria-expanded=true]')]
        .map((el) => {
          const label = el.getAttribute('aria-label');
          return label && isControlName(label) ? label : el.tagName;
        })
        .join(',')}`,
      `html=${document.documentElement.className}`,
      `body=${document.body?.className ?? ''}`,
      `path=${location.pathname.replace(/\d+/g, 'N').replace(/#.*/, '')}#${location.hash.split('/')[0]}`,
      `nav=${Math.round(document.querySelector('[role=navigation]')?.getBoundingClientRect().width ?? -1)}`,
      `w=${Math.round(innerWidth / 200)}`,
    ].join(' ');

  // Alt+Shift+C records the page as it is, for states the signature doesn't tell apart (a selected note).
  const record = async (manual = false) => {
    const sig = signature() + (manual ? ` manual=${count}` : '');
    if (seen.has(sig) || !document.body || count >= 40) return;
    seen.add(sig);
    const index = count++;
    const out: string[] = [`# ${sig}`, `# viewport ${innerWidth}x${innerHeight} dpr ${devicePixelRatio} at ${new Date().toISOString()}`];
    // Open layers first, then the whole page with what's left of the budget.
    for (const layer of openLayers()) {
      out.push('## layer');
      describe(layer, 0, out);
    }
    out.push('## page');
    describe(document.documentElement, 0, out);
    await browser.storage.local.set({ [`${prefix}${(await firstIndex) + index}`]: await pack(out.join('\n')) });
    // The site's sheets with the first record and again with each manual one, since sites load some lazily.
    if (index === 0 || manual) await browser.storage.local.set({ [`bg.capture.${name}.css`]: await pack(await siteCss(ours)) });
  };
  // Debounced, but never more than 2.5s behind, since some pages never go quiet.
  let first = 0;
  const run = () => {
    first = 0;
    void record().catch(() => undefined);
  };
  const schedule = () => {
    clearTimeout(timer);
    const now = performance.now();
    if (!first) first = now;
    timer = window.setTimeout(run, Math.max(0, Math.min(700, first + 2500 - now)));
  };
  const observer = new MutationObserver(schedule);
  const start = () => {
    observer.observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'aria-hidden', 'style'] });
    timer = window.setTimeout(run, 3000);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
  window.addEventListener('resize', schedule);
  const onKey = (e: KeyboardEvent) => {
    if (e.altKey && e.shiftKey && e.code === 'KeyC') void record(true).catch(() => undefined);
  };
  window.addEventListener('keydown', onKey, true);
  return () => {
    observer.disconnect();
    clearTimeout(timer);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('keydown', onKey, true);
  };
}

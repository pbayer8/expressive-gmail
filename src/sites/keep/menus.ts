/**
 * Keep's menus and popups unroll from the edge beside the button that opened them, as the app's menus do. The motion
 * is components.css's (`data-expressive-unroll`); this says which way. Keep shows them by clearing an inline
 * `display: none` or `aria-hidden` on a child of body, puts each below its button when there's room and above when
 * there isn't, and records neither, so the side comes from where the menu lands against the press that opened it
 * (or the focused button, from the keyboard).
 */

/** Body-level menus (.VIpgJd-xl07Ob), the background options (.nEeMgc-V68bde-sKfxWe) and the reminder popup (.zyxPWd-L9AdLc). */
const POPUP = ':is(.VIpgJd-xl07Ob[role="menu"], .nEeMgc-V68bde-sKfxWe, .zyxPWd-L9AdLc)';
/** `down` or `up` while it opens and stays open; `open` for one already open when the skin started, which doesn't move. */
const ATTR = 'data-expressive-unroll';
/** A press older than this didn't open the menu. */
const PRESS_MS = 1000;

const shown = (el: HTMLElement) => el.style.display !== 'none' && el.getAttribute('aria-hidden') !== 'true';

/** Up when the menu sits above the point it opened from, else down. */
export function unrollSide(menu: { top: number; bottom: number }, anchorY: number | null): 'up' | 'down' {
  return anchorY !== null && menu.bottom <= anchorY + 8 && menu.top < anchorY ? 'up' : 'down';
}

export function unrollMenus(): () => void {
  const body = document.body;
  let press: { y: number; at: number } | null = null;
  const onPress = (e: PointerEvent) => {
    press = { y: e.clientY, at: performance.now() };
  };
  document.addEventListener('pointerdown', onPress, true);

  const anchorY = (): number | null => {
    if (press && performance.now() - press.at < PRESS_MS) return press.y;
    const focused = document.activeElement;
    if (!focused || focused === body) return null;
    const r = focused.getBoundingClientRect();
    return r.top + r.height / 2;
  };

  const update = (el: HTMLElement) => {
    if (!shown(el)) {
      el.removeAttribute(ATTR);
      return;
    }
    if (el.hasAttribute(ATTR)) return;
    el.setAttribute(ATTR, unrollSide(el.getBoundingClientRect(), anchorY()));
  };

  const watched = new WeakSet<Element>();
  const popups = new MutationObserver((records) => {
    for (const r of records) update(r.target as HTMLElement);
  });
  const watch = (el: Element) => {
    if (watched.has(el)) return;
    watched.add(el);
    popups.observe(el, { attributes: true, attributeFilter: ['style', 'aria-hidden'] });
  };
  body.querySelectorAll<HTMLElement>(`:scope > ${POPUP}`).forEach((el) => {
    watch(el);
    if (shown(el)) el.setAttribute(ATTR, 'open');
  });

  const children = new MutationObserver((records) => {
    for (const r of records)
      for (const node of r.addedNodes)
        if (node instanceof HTMLElement && node.parentElement === body && node.matches(POPUP)) {
          watch(node);
          update(node);
        }
  });
  children.observe(body, { childList: true });

  return () => {
    document.removeEventListener('pointerdown', onPress, true);
    popups.disconnect();
    children.disconnect();
    body.querySelectorAll(`[${ATTR}]`).forEach((el) => el.removeAttribute(ATTR));
  };
}

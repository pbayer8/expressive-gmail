/**
 * Keep zooms a note open out of its card by scaling the open note's frame (a CSS transition on `transform`, from the
 * card's size to none), and the scale shrinks the corners with it: 28 drawn at 0.4 is 11, sharper than the card the
 * note came from. While the zoom runs, the corners run the other way, each axis by its own scale, so they start as
 * the card's and grow steadily into the open note's. Closing runs the same in reverse.
 *
 * keep.css draws the open note's corners from `--keep-open-rx` / `--keep-open-ry` (registered lengths); an animation
 * of those sits under the sheet's !important corner rule and still reaches it through var().
 */

const FRAME = '.XKSfm-L9AdLc .IZ65Hb-n0tgWb';

function tokenPx(name: string, fallback: number): number {
  const value = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** The x and y scale of a transform value; null if it can't be read. */
function scaleOf(transform: string): [number, number] | null {
  try {
    const m = new DOMMatrixReadOnly(transform === 'none' || !transform ? undefined : transform);
    return [Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)];
  } catch {
    return null;
  }
}

type ZoomKey = { offset: number; scale: [number, number] };

/** Points added between two zoom keyframes, so the corners follow 1/scale instead of a straight line between its ends. */
const STEPS = 6;

/**
 * Corner keyframes for a zoom's keyframes (offset, x and y scale). The drawn corner grows from the card's at the
 * smallest scale to the open note's at full size, each axis by its own scale; the corner set on the frame is the drawn
 * one divided by the scale. Null when nothing scales.
 */
export function cornerFrames(keys: ZoomKey[], card: number, open: number): Keyframe[] | null {
  if (!keys.length || keys.some(({ scale: [sx, sy] }) => sx <= 0.01 || sy <= 0.01)) return null;
  const least = [0, 1].map((axis) => Math.min(...keys.map((k) => k.scale[axis] ?? 1)));
  if (least.every((s) => s >= 0.98)) return null;
  const radius = (s: number, axis: number) => {
    const from = least[axis] ?? 1;
    const opened = from >= 0.98 ? 1 : Math.min(1, Math.max(0, (s - from) / (1 - from)));
    return `${+((card + (open - card) * opened) / s).toFixed(2)}px`;
  };
  const corner = ([sx, sy]: [number, number]) => ({ '--keep-open-rx': radius(sx, 0), '--keep-open-ry': radius(sy, 1) });
  const frames: Keyframe[] = [];
  keys.forEach((key, i) => {
    frames.push({ ...corner(key.scale), offset: key.offset });
    const next = keys[i + 1];
    if (!next) return;
    for (let step = 1; step < STEPS; step++) {
      const t = step / STEPS;
      const at = (a: number, b: number) => a + (b - a) * t;
      frames.push({
        ...corner([at(key.scale[0], next.scale[0]), at(key.scale[1], next.scale[1])]),
        offset: at(key.offset, next.offset),
      });
    }
  });
  return frames;
}

export function followNoteZoom(): () => void {
  const onRun = (event: Event) => {
    const frame = event.target;
    if (!(event instanceof TransitionEvent) || event.propertyName !== 'transform' || !(frame instanceof HTMLElement) || !frame.matches(FRAME)) return;
    const zoom = frame.getAnimations().find((a) => (a as Partial<CSSTransition>).transitionProperty === 'transform');
    const effect = zoom?.effect;
    if (!zoom || !(effect instanceof KeyframeEffect)) return;
    const keys: ZoomKey[] = [];
    for (const k of effect.getKeyframes()) {
      const scale = scaleOf(String(k.transform ?? 'none'));
      if (!scale) return;
      keys.push({ offset: k.computedOffset, scale });
    }
    const corners = cornerFrames(
      keys,
      tokenPx('--md-sys-shape-corner-large-increased', 20),
      tokenPx('--md-sys-shape-corner-extra-large', 28),
    );
    if (!corners) return;
    const { duration, easing, delay } = effect.getTiming();
    // The zoom's own timing, started when it started (transitionrun comes a frame late), so both move together.
    const follow = frame.animate(corners, { duration, easing, delay });
    if (zoom.startTime !== null) follow.startTime = zoom.startTime;
  };
  document.addEventListener('transitionrun', onRun, true);
  return () => document.removeEventListener('transitionrun', onRun, true);
}

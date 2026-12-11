/**
 * The search page's filters (Types, Labels, Things, and People without a photo) show icons that Keep paints as images
 * in its own colours. keep.css redraws each one as a mask in the theme's colours, over one of the app's shapes, so this
 * copies the image to `--expressive-glyph`. Keep rebuilds a section's tiles when notes change, classes and all, before
 * an observer hears of them; a photo, set inline, is left alone.
 */

const PAGE = 'x5ghY-MJoBVe-sKfxWe';
export const GLYPH = `.${PAGE} :is(.eNQpWc, .x00ATb, .mdiTk, .GEUYHe [class*='JNdkSc']) .x5ghY-MJoBVe-yOOK0-Bz112c`;
const VAR = '--expressive-glyph';

/** The image Keep's stylesheet gives the icon, or null for a photo or no image. */
export function glyphOf(el: HTMLElement): string | null {
  if (el.style.backgroundImage) return null;
  const image = getComputedStyle(el).backgroundImage;
  return image.startsWith('url(') ? image : null;
}

export function filterGlyphs(): () => void {
  const mark = (el: HTMLElement) => {
    if (el.style.getPropertyValue(VAR)) return;
    const glyph = glyphOf(el);
    if (glyph) el.style.setProperty(VAR, glyph);
  };
  const scan = (root: ParentNode) => root.querySelectorAll<HTMLElement>(GLYPH).forEach(mark);
  scan(document);

  const observer = new MutationObserver((records) => {
    for (const r of records)
      for (const node of r.addedNodes) {
        if (!(node instanceof HTMLElement)) continue;
        if (node.matches(GLYPH)) mark(node);
        else if (node.closest(`.${PAGE}`) || node.querySelector(`.${PAGE}`)) scan(node);
      }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  return () => {
    observer.disconnect();
    document.querySelectorAll<HTMLElement>(GLYPH).forEach((el) => el.style.removeProperty(VAR));
  };
}

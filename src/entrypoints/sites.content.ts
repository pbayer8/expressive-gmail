import { siteFor } from '../sites';
import { SKIN_MATCHES } from '../sites/hosts';
import { whileSiteEnabled } from '../sites/enabled';
import { SKIN_STYLE_IDS, startSkin } from '../sites/skin';

// Google sites other than Gmail: the site keeps its own app, and src/sites/ restyles it in the app's theme.
export default defineContentScript({
  matches: SKIN_MATCHES,
  runAt: 'document_start',
  allFrames: false,
  main(ctx) {
    const site = siteFor(location.hostname);
    if (!site) return;
    // On unless switched off in the popup; switching applies live.
    ctx.onInvalidated(whileSiteEnabled(site.name, () => startSkin(site, browser.runtime.getURL('/'))));
    // Dev builds only (VITE_SKIN_CAPTURE=1): record the live page's structure for writing the skin (src/sites/capture.ts).
    if (import.meta.env.VITE_SKIN_CAPTURE === '1') void import('../sites/capture').then(({ startCapture }) => ctx.onInvalidated(startCapture(site.name, SKIN_STYLE_IDS)));
  },
});

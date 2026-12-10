import { siteFor } from '../sites';
import { SKIN_MATCHES } from '../sites/hosts';
import { startSkin } from '../sites/skin';

// Google sites other than Gmail: the site keeps its own app, and src/sites/ restyles it in the app's theme.
export default defineContentScript({
  matches: SKIN_MATCHES,
  runAt: 'document_start',
  allFrames: false,
  main(ctx) {
    const site = siteFor(location.hostname);
    if (!site) return;
    ctx.onInvalidated(startSkin(site, browser.runtime.getURL('/')));
  },
});

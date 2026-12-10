import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { createRoot } from 'react-dom/client';
import uiCss from '../../app/ui/ui.css?inline';
import sheetCss from '../../app/features/settings/sheet.css?inline';
import { IconButton } from '../../app/ui/Button';
import { TooltipProvider } from '../../app/ui/Tooltip';
import type { SiteSkin } from '../skin';
import siteUiCss from './site-ui.css?inline';
import { ThemeSheet } from './ThemeSheet';

/** The site's top bar is re-rendered by the site; the button's slot goes back in before `before` whenever it goes missing. */
function useSlot(before: string): HTMLElement | null {
  const [slot] = useState(() => {
    const el = document.createElement('span');
    el.className = 'expressive-slot';
    return el;
  });
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    const place = () => {
      const anchor = document.querySelector(before);
      if (!anchor?.parentNode) return setPlaced(false);
      if (slot.nextSibling !== anchor) anchor.parentNode.insertBefore(slot, anchor);
      setPlaced(true);
    };
    place();
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        place();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      slot.remove();
    };
  }, [before, slot]);
  return placed ? slot : null;
}

function SiteUi({ site }: { site: SiteSkin }) {
  const [open, setOpen] = useState(false);
  const slot = useSlot(site.button!.before);
  return (
    <TooltipProvider>
      {slot && createPortal(<IconButton icon="palette" label="Quick settings" className="expressive-button" onClick={() => setOpen(true)} />, slot)}
      <ThemeSheet site={site} open={open} onOpenChange={setOpen} />
    </TooltipProvider>
  );
}

/** Gmail's components on the site: its stylesheet, a React root, and the theme button in the top bar. */
export function mountSiteUi(site: SiteSkin): () => void {
  const host = document.createElement('div');
  host.id = 'expressive-ui';
  const style = document.createElement('style');
  // The site sheet first: its resets lose ties to the app's component rules.
  style.textContent = [siteUiCss, uiCss, sheetCss].join('\n');
  const mountPoint = document.createElement('div');
  host.append(style, mountPoint);
  document.body.append(host);
  const root = createRoot(mountPoint);
  root.render(<SiteUi site={site} />);
  return () => {
    root.unmount();
    host.remove();
  };
}

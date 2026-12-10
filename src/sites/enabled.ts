/**
 * Each site skin can be switched off from the popup, as the new Gmail can (`bg.enabled`). The choice lives in
 * extension storage and applies live. The site's own localStorage keeps a copy, so a page starts in the right state
 * before storage answers and a switched-off skin never flashes on.
 */
export const siteEnabledKey = (name: string) => `bg.enabled.${name}`;
const CACHE_KEY = 'expressive.enabled';

function cached(): boolean {
  try {
    return localStorage.getItem(CACHE_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Runs `start` while the site's skin is on, and its cleanup whenever it's switched off. Returns the cleanup. */
export function whileSiteEnabled(name: string, start: () => () => void): () => void {
  const key = siteEnabledKey(name);
  let stop: (() => void) | undefined;
  const set = (on: boolean) => {
    try {
      localStorage.setItem(CACHE_KEY, on ? '1' : '0');
    } catch {
      // Storage blocked: the next load starts on, then follows the stored choice.
    }
    if (on && !stop) stop = start();
    else if (!on && stop) {
      stop();
      stop = undefined;
    }
  };
  set(cached());
  void browser.storage.local.get(key).then(
    (s) => set(s[key] !== false),
    () => undefined,
  );
  const onChanged = (changes: Record<string, { newValue?: unknown }>, area: string) => {
    if (area === 'local' && key in changes) set(changes[key]!.newValue !== false);
  };
  browser.storage.onChanged.addListener(onChanged);
  return () => {
    browser.storage.onChanged.removeListener(onChanged);
    stop?.();
    stop = undefined;
  };
}

import type { SkinHost } from './hosts';
import type { SiteSkin } from './skin';
import keepCss from './keep/keep.css?inline';

/** One skin per host in hosts.ts; typecheck fails until each has one. */
const SKINS: Record<SkinHost, Omit<SiteSkin, 'host'>> = {
  'keep.google.com': { name: 'keep', css: keepCss },
};

export function siteFor(host: string): SiteSkin | undefined {
  const skin = (SKINS as Record<string, Omit<SiteSkin, 'host'>>)[host];
  return skin && { host, ...skin };
}

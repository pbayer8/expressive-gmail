import type { SkinHost } from './hosts';
import type { SiteSkin } from './skin';
import { calendar } from './calendar';
import { keep } from './keep';

/** One skin per host in hosts.ts; typecheck fails until each has one. */
const SKINS: Record<SkinHost, Omit<SiteSkin, 'host'>> = {
  'keep.google.com': keep,
  'calendar.google.com': calendar,
};

export function siteFor(host: string): SiteSkin | undefined {
  const skin = (SKINS as Record<string, Omit<SiteSkin, 'host'>>)[host];
  return skin && { host, ...skin };
}

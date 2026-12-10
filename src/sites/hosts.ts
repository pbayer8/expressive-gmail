/** Hosts the site skins (src/sites/) restyle. Free of imports because wxt.config.ts reads it. */
export const SKIN_HOSTS = ['keep.google.com', 'calendar.google.com'] as const;
export type SkinHost = (typeof SKIN_HOSTS)[number];

export const SKIN_MATCHES = SKIN_HOSTS.map((host) => `https://${host}/*`);

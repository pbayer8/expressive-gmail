import type { SiteSkin } from '../skin';
import css from './calendar.css?inline';

export const calendar: Omit<SiteSkin, 'host'> = {
  name: 'calendar',
  title: 'Calendar',
  css,
  button: { before: 'header :is([aria-label="Support"], [aria-label="Settings menu"])' },
  // Calendar paints its page from the GM3 tokens the skin sets, so its own scheme comes from its body: .CcsDpe dark,
  // .PC2yOb the device's (its sheet follows prefers-color-scheme), else light.
  siteDark: (systemDark) => {
    const body = document.body;
    if (!body?.classList.contains('DO879e')) return null;
    return body.classList.contains('PC2yOb') ? systemDark : body.classList.contains('CcsDpe');
  },
};

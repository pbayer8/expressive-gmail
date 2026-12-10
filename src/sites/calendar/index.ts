import type { SiteSkin } from '../skin';
import css from './calendar.css?inline';

export const calendar: Omit<SiteSkin, 'host'> = {
  name: 'calendar',
  title: 'Calendar',
  css,
  button: { before: 'header :is([aria-label="Support"], [aria-label="Settings menu"])' },
};

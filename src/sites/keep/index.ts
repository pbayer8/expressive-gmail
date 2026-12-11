import type { SiteSkin } from '../skin';
import css from './keep.css?inline';
import { noteColorsCss } from './notes';
import { unrollMenus } from './menus';
import { filterGlyphs } from './search';
import { followNoteZoom } from './zoom';

export const keep: Omit<SiteSkin, 'host'> = {
  name: 'keep',
  title: 'Keep',
  css,
  button: { before: 'header [role="button"][aria-label="Settings"]' },
  options: [
    {
      key: 'notes',
      title: 'Note colors',
      description: 'Keep’s note colors, or the same colors in tones that match your theme.',
      choices: [
        { value: 'tonal', label: 'Match theme' },
        { value: 'keep', label: 'Keep’s' },
      ],
      default: 'tonal',
    },
  ],
  enhance: () => {
    const stops = [followNoteZoom(), unrollMenus(), filterGlyphs()];
    return () => stops.forEach((stop) => stop());
  },
  themeCss: ({ dark, prefs }, vars) => (prefs.notes === 'tonal' ? noteColorsCss(vars['--md-sys-color-primary'] ?? '#0b57d0', dark) : ''),
};

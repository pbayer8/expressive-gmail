import type { SchemeVariant } from '../../theme/color';
import type { IconName } from '../../ui/Icon';
import type { ThemeChoice } from '../../theme/scheme';

/** The theme choices every settings surface offers: Quick settings, Settings > Appearance and the site skins' sheet (src/sites/). */

export const THEME_MODE_OPTIONS: { value: ThemeChoice['themeMode']; label: string; icon: IconName }[] = [
  { value: 'light', label: 'Light', icon: 'light_mode' },
  { value: 'dark', label: 'Dark', icon: 'dark_mode' },
  { value: 'system', label: 'System', icon: 'brightness_auto' },
];

export const VARIANT_OPTIONS: { value: SchemeVariant; label: string }[] = [
  { value: 'tonal-spot', label: 'Tonal spot' },
  { value: 'vibrant', label: 'Vibrant' },
  { value: 'expressive', label: 'Expressive' },
  { value: 'neutral', label: 'Neutral' },
];

export const CONTRAST_OPTIONS: { value: '0' | '0.5' | '1'; label: string }[] = [
  { value: '0', label: 'Standard' },
  { value: '0.5', label: 'Medium' },
  { value: '1', label: 'High' },
];

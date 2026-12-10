import { SEED_PRESETS } from '../../theme/color';
import { updateSettings, useSettings } from '../../state/settings';
import { Swatch } from '../wallpaper/Swatch';
import { CustomSwatch, RandomSwatch } from './ColorChoices';

export interface PictureSwatch {
  seed: string;
  selected: boolean;
  url: string | null;
  colors: string[];
  apply: () => void;
}

/** Android's wallpaper-picker colours: your picture's when there is one, Google's, the presets, random and your own. */
export function ThemeSwatches({ picture }: { picture?: PictureSwatch | null }) {
  const themeSource = useSettings((s) => s.themeSource);
  const seed = useSettings((s) => s.seed);
  return (
    <div className="swatches-wallpaper" role="group" aria-label="Colors">
      {picture && (
        <Swatch
          seed={picture.seed}
          label="From your picture"
          selected={picture.selected}
          photo={picture.url ? { url: picture.url, colors: picture.colors } : undefined}
          onClick={picture.apply}
        />
      )}
      <Swatch seed="#0b57d0" google label="Google" selected={themeSource === 'google'} onClick={() => updateSettings({ themeSource: 'google' })} />
      {SEED_PRESETS.map((p) => (
        <Swatch
          key={p.seed}
          seed={p.seed}
          label={p.name}
          selected={themeSource === 'dynamic' && seed === p.seed}
          onClick={() => updateSettings({ themeSource: 'dynamic', seed: p.seed })}
        />
      ))}
      <RandomSwatch />
      <CustomSwatch pictureSelected={picture?.selected} />
    </div>
  );
}

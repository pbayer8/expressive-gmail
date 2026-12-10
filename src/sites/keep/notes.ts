import { Blend, Hct, argbFromHex, hexFromArgb } from '@material/material-color-utilities';

/**
 * Keep's note colours. Keep marks a coloured note, its select check and its palette swatch with
 * `<code>-h1U9Be-hxXJme`, where the code is Keep's renamed colour name (the default, no colour, is `zTETae`).
 * `light` and `dark` are the values Keep paints in each scheme; the tones keep their hue and chroma.
 */
export const KEEP_COLORS: { name: string; code: string; light: string; dark: string }[] = [
  { name: 'Coral', code: 'oq6NAc', light: '#faafa8', dark: '#77172e' },
  { name: 'Peach', code: 'PL7Zl', light: '#f39f76', dark: '#692b17' },
  { name: 'Sand', code: 'gS7Ybc', light: '#fff8b8', dark: '#7c4a03' },
  { name: 'Mint', code: 'nllRtd', light: '#e2f6d3', dark: '#264d3b' },
  { name: 'Sage', code: 'QCWUNe', light: '#b4ddd3', dark: '#0c625d' },
  { name: 'Fog', code: 'v3pZbf', light: '#d4e4ed', dark: '#256377' },
  { name: 'Storm', code: 'rxVFIc', light: '#aeccdc', dark: '#284255' },
  { name: 'Dusk', code: 'O2jK', light: '#d3bfdb', dark: '#472e5b' },
  { name: 'Blossom', code: 'jSQ0xf', light: '#f6e2dd', dark: '#6c394f' },
  { name: 'Clay', code: 'jVAvLd', light: '#e9e3d4', dark: '#4b443a' },
  { name: 'Chalk', code: 'mrxPge', light: '#efeff1', dark: '#232427' },
];

export interface NoteTones {
  /** The card. */
  bg: string;
  /** Text and icons on it. */
  fg: string;
  /** Chips on it. */
  chip: string;
}

const solved = new Map<string, NoteTones>();

/**
 * A Keep colour as a Material container: Keep's hue for the scheme, turned halfway toward the theme's primary
 * (Material's harmonize turns up to 15°; half keeps Sand from going green), at the tones Material gives containers
 * (90 light, 30 dark) with readable text (10 and 90). Chroma is Keep's own up to 32, so Chalk and Clay stay quiet.
 */
export function noteTones(color: (typeof KEEP_COLORS)[number], primary: string, dark: boolean): NoteTones {
  const key = `${color.name}|${primary}|${dark}`;
  let tones = solved.get(key);
  if (!tones) {
    const source = argbFromHex(dark ? color.dark : color.light);
    const { hue: from, chroma: own } = Hct.fromInt(source);
    const turn = ((Hct.fromInt(Blend.harmonize(source, argbFromHex(primary))).hue - from + 540) % 360) - 180;
    const hue = (from + turn / 2 + 360) % 360;
    const chroma = Math.min(Math.max(own, 4), 32);
    const at = (tone: number, c = chroma) => hexFromArgb(Hct.from(hue, c, tone).toInt());
    tones = dark ? { bg: at(30), fg: at(90, Math.min(chroma, 16)), chip: at(38) } : { bg: at(90), fg: at(10, Math.min(chroma, 24)), chip: at(84) };
    solved.set(key, tones);
  }
  return tones;
}

/** The note colours as custom properties on Keep's colour classes, which keep.css paints with when the choice is "Match theme". */
export function noteColorsCss(primary: string, dark: boolean): string {
  return KEEP_COLORS.map((c) => {
    const t = noteTones(c, primary, dark);
    return `.${c.code}-h1U9Be-hxXJme{--note-bg:${t.bg};--note-fg:${t.fg};--note-chip:${t.chip}}`;
  }).join('');
}

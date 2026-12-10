import { Dialog as BaseDialog } from '@base-ui/react/dialog';
import { updateSettings, useSettings } from '../../app/state/settings';
import { IconButton } from '../../app/ui/Button';
import { ConnectedButtonGroup } from '../../app/ui/ButtonGroup';
import { RadioRow } from '../../app/features/settings/RadioRow';
import { ThemeSwatches } from '../../app/features/settings/ThemeSwatches';
import { CONTRAST_OPTIONS, THEME_MODE_OPTIONS, VARIANT_OPTIONS } from '../../app/features/settings/themeOptions';
import { prefsFor, setSitePref, useSitePrefs } from '../prefs';
import type { SiteSkin } from '../skin';

/** Gmail's Quick settings sheet, on another Google site: the same theme controls and settings, plus the site's own choices. */
export function ThemeSheet({ site, open, onOpenChange }: { site: SiteSkin; open: boolean; onOpenChange: (open: boolean) => void }) {
  const themeMode = useSettings((s) => s.themeMode);
  const dynamic = useSettings((s) => s.themeSource === 'dynamic');
  const variant = useSettings((s) => s.variant);
  const contrast = useSettings((s) => s.contrast);
  const options = site.options ?? [];
  const stored = useSitePrefs((s) => s.all[site.name]);
  const prefs = prefsFor(options, stored);
  return (
    <BaseDialog.Root open={open} onOpenChange={onOpenChange}>
      <BaseDialog.Portal>
        <BaseDialog.Backdrop className="m3-scrim m3-scrim--light" />
        <BaseDialog.Popup className="side-sheet" aria-label="Quick settings">
          <header className="side-sheet__head">
            <BaseDialog.Title className="md-title-large side-sheet__title">Quick settings</BaseDialog.Title>
            <BaseDialog.Close render={<IconButton icon="close" label="Close" />} />
          </header>
          <div className="side-sheet__body">
            <p className="md-body-medium site-sheet__note">Your Expressive Gmail theme. Changes here show in Gmail too.</p>
            <section className="qs-section">
              <h3 className="md-title-small qs-title">Theme</h3>
              <ConnectedButtonGroup label="Theme" value={themeMode} onChange={(v) => updateSettings({ themeMode: v })} options={THEME_MODE_OPTIONS} />
              <ThemeSwatches />
            </section>
            {dynamic && (
              <section className="qs-section">
                <h3 className="md-title-small qs-title">Style</h3>
                {VARIANT_OPTIONS.map((o) => (
                  <RadioRow key={o.value} name="variant" value={o.value} current={variant} onChange={(v) => updateSettings({ variant: v })}>
                    {o.label}
                  </RadioRow>
                ))}
                <h3 className="md-title-small qs-title site-sheet__subtitle">Contrast</h3>
                <ConnectedButtonGroup
                  label="Contrast"
                  value={String(contrast) as (typeof CONTRAST_OPTIONS)[number]['value']}
                  onChange={(v) => updateSettings({ contrast: Number(v) })}
                  options={CONTRAST_OPTIONS}
                />
              </section>
            )}
            {options.map((o) => (
              <section key={o.key} className="qs-section">
                <h3 className="md-title-small qs-title">{o.title}</h3>
                {o.description && <p className="md-body-medium site-sheet__note">{o.description}</p>}
                <ConnectedButtonGroup label={o.title} value={prefs[o.key]!} onChange={(v) => setSitePref(site.name, o.key, v)} options={o.choices} />
              </section>
            ))}
          </div>
        </BaseDialog.Popup>
      </BaseDialog.Portal>
    </BaseDialog.Root>
  );
}

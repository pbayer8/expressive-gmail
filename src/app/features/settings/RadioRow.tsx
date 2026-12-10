import type { ReactNode } from 'react';

/** One choice of a set, as a full-width row: Quick settings and the site skins' sheet. */
export function RadioRow<T extends string>({ name, value, current, onChange, children }: { name: string; value: T; current: T; onChange: (v: T) => void; children: ReactNode }) {
  return (
    <label className="radio-row">
      <input type="radio" name={name} checked={value === current} onChange={() => onChange(value)} className="m3-radio" />
      <span className="md-body-large">{children}</span>
    </label>
  );
}

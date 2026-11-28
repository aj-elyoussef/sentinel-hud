export const DEG = Math.PI / 180;

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

/** Normalise any angle to [0, 360). */
export const wrap360 = (deg: number): number => ((deg % 360) + 360) % 360;

/** Shortest signed delta from `from` to `to`, in (-180, 180]. */
export const angleDelta = (from: number, to: number): number => {
  const d = wrap360(to - from);
  return d > 180 ? d - 360 : d;
};

/** Frame-rate independent exponential smoothing factor. */
export const smoothK = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);

export const pad = (n: number, width: number): string =>
  Math.round(Math.abs(n)).toString().padStart(width, '0');

export const signed = (n: number, digits = 1): string =>
  `${n >= 0 ? '+' : '-'}${Math.abs(n).toFixed(digits)}`;

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;
export const cardinal = (deg: number): string => CARDINALS[Math.round(wrap360(deg) / 45) % 8];

import { HUD } from '../config/hud';
import { pad, wrap360 } from '../lib/math';
import type { Telemetry, Track } from '../types/telemetry';

export interface TargetBearing {
  track: Track;
  /** Degrees left (−) / right (+) of boresight. */
  relDeg: number;
  absDeg: number;
  clock: number;
  /** Box height as % of frame — a crude range proxy. */
  sizePct: number;
}

/** Bearing of a track relative to boresight, using the assumed camera HFOV. */
export function bearingOf(track: Track, t: Telemetry): TargetBearing {
  const { w, h } = t.frame;
  const cx = track.display.x + track.display.w / 2;
  const norm = w > 0 ? cx / w - 0.5 : 0; // −0.5..0.5
  const relDeg = norm * HUD.cameraHfovDeg;
  const clockRaw = Math.round(relDeg / 30);
  const clock = ((12 + clockRaw - 1) % 12) + 1;
  return {
    track,
    relDeg,
    absDeg: wrap360(t.heading + relDeg),
    clock,
    sizePct: h > 0 ? Math.round((track.display.h / h) * 100) : 0,
  };
}

/** Targets ordered: locked first, then nearest (largest) first. */
export function rankedTargets(t: Telemetry): TargetBearing[] {
  return t.tracks
    .map((tr) => bearingOf(tr, t))
    .sort((a, b) => {
      if (a.track.id === t.lockId) return -1;
      if (b.track.id === t.lockId) return 1;
      return b.sizePct - a.sizePct;
    });
}

export const fmtHeading = (deg: number): string => `${pad(Math.round(deg) % 360, 3)}°`;

export const fmtCoord = (v: number | null, pos: string, neg: string): string =>
  v == null ? 'NO FIX' : `${Math.abs(v).toFixed(5)}°${v >= 0 ? pos : neg}`;

export const trackTag = (tr: Track): string => `T-${tr.id.toString().padStart(2, '0')}`;

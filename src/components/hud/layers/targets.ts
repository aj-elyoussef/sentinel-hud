import { HUD, HUD_COLORS } from '../../../config/hud';
import { clamp } from '../../../lib/math';
import type { BBox, FrameInfo, Track } from '../../../types/telemetry';
import { font, type Geometry } from './common';

export type Rect = BBox;

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

const rectNearPoint = (r: Rect, px: number, py: number, radius: number): boolean => {
  const nx = clamp(px, r.x, r.x + r.w);
  const ny = clamp(py, r.y, r.y + r.h);
  return Math.hypot(nx - px, ny - py) < radius;
};

/** Maps source-frame pixels to viewport pixels, matching CSS `object-fit: cover`. */
export interface FrameMapper {
  s: number;
  ox: number;
  oy: number;
}

export const coverMapper = (g: Geometry, frame: FrameInfo): FrameMapper => {
  const s = Math.max(g.w / frame.w, g.h / frame.h);
  return { s, ox: (g.w - frame.w * s) / 2, oy: (g.h - frame.h * s) / 2 };
};

const mapBox = (b: BBox, m: FrameMapper): BBox => ({
  x: m.ox + b.x * m.s,
  y: m.oy + b.y * m.s,
  w: b.w * m.s,
  h: b.h * m.s,
});

/** Picks the track whose centre is nearest the boresight, within the lock radius. */
export function findLock(g: Geometry, tracks: readonly Track[], frame: FrameInfo): number | null {
  if (!tracks.length || frame.w === 0) return null;
  const m = coverMapper(g, frame);
  const lockR = g.unit * HUD.lockRadiusFrac;
  let best = Infinity;
  let id: number | null = null;
  for (const t of tracks) {
    const b = mapBox(t.display, m);
    const d = Math.hypot(b.x + b.w / 2 - g.cx, b.y + b.h / 2 - g.cy);
    if (d < lockR && d < best) {
      best = d;
      id = t.id;
    }
  }
  return id;
}

/**
 * Minimal corner-bracket target boxes. No fills, no full rectangles, and
 * labels are pushed out of the central clear zone so the boresight stays clean.
 */
export function drawTargets(
  ctx: CanvasRenderingContext2D,
  g: Geometry,
  tracks: readonly Track[],
  frame: FrameInfo,
  lockId: number | null,
  now: number,
  reserved: readonly Rect[] = [],
): void {
  if (!tracks.length || frame.w === 0) return;
  const m = coverMapper(g, frame);
  const clearR = g.unit * HUD.clearZoneFrac;
  const fs = Math.max(10, g.unit * 0.019);
  const placed: Rect[] = [...reserved];

  ctx.save();
  ctx.font = font(fs, 600);

  for (const t of tracks) {
    const b = mapBox(t.display, m);
    if (b.x + b.w < 0 || b.y + b.h < 0 || b.x > g.w || b.y > g.h) continue;

    const locked = t.id === lockId;
    const fadeIn = clamp((now - t.born) / 250, 0, 1);
    const stale = clamp(1 - (now - t.lastSeen - 150) / (HUD.trackTtlMs - 150), 0, 1);
    const alpha = fadeIn * stale;
    if (alpha <= 0.02) continue;

    const color = locked ? HUD_COLORS.alert : HUD_COLORS.primary;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = locked ? 2 : 1.5;

    // Locked brackets "breathe" slightly inward.
    const inset = locked ? Math.sin(now / 160) * 1.5 + 1.5 : 0;
    const x = b.x - inset;
    const y = b.y - inset;
    const w = b.w + inset * 2;
    const h = b.h + inset * 2;
    const L = clamp(Math.min(w, h) * 0.22, 6, 24);

    ctx.beginPath();
    ctx.moveTo(x, y + L); ctx.lineTo(x, y); ctx.lineTo(x + L, y);
    ctx.moveTo(x + w - L, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w, y + L);
    ctx.moveTo(x + w, y + h - L); ctx.lineTo(x + w, y + h); ctx.lineTo(x + w - L, y + h);
    ctx.moveTo(x + L, y + h); ctx.lineTo(x, y + h); ctx.lineTo(x, y + h - L);
    ctx.stroke();

    const label = `${t.cls.toUpperCase()} ${Math.round(t.score * 100)}%`;
    const tag = `T-${t.id.toString().padStart(2, '0')}${locked ? ' LCK' : ''}`;
    const lw = Math.max(ctx.measureText(label).width, ctx.measureText(tag).width);
    const lh = fs * 2.3;
    const lx = clamp(x, 4, g.w - lw - 4);

    // Candidate label slots: above the box, below it, then stacked further up.
    // The first slot that avoids the clear zone, the screen edge and every
    // label already placed this frame wins.
    const slots = [y - 5 - lh, y + h + 5, y - 5 - lh * 2, y + h + 5 + lh];
    let top = slots[0];
    for (const cand of slots) {
      const r: Rect = { x: lx, y: cand, w: lw, h: lh };
      if (cand < g.top + 4 || cand + lh > g.h - 4) continue;
      if (rectNearPoint(r, g.cx, g.cy, clearR)) continue;
      if (placed.some((o) => overlaps(o, r))) continue;
      top = cand;
      break;
    }
    placed.push({ x: lx, y: top, w: lw, h: lh });

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.globalAlpha = alpha * 0.7;
    ctx.fillText(tag, lx, top);
    ctx.globalAlpha = alpha;
    ctx.fillText(label, lx, top + fs * 1.15);
  }

  ctx.restore();
}

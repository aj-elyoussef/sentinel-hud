import { HUD, HUD_COLORS } from '../../../config/hud';
import { DEG, clamp } from '../../../lib/math';
import type { Attitude } from '../../../sensors/attitudeMath';
import { font, line, type Geometry } from './common';
import type { Rect } from './targets';

/**
 * Artificial horizon + pitch ladder.
 *
 * Rendered in a frame rotated by −roll and translated by pitch, so the horizon
 * stays world-locked. Positive rungs are solid, negative rungs dashed, and rung
 * end-ticks point toward the horizon (standard HUD symbology). Rungs fade
 * toward the clip edge instead of being hard-cut.
 */
export function drawHorizon(ctx: CanvasRenderingContext2D, g: Geometry, att: Attitude): void {
  const ppd = g.unit * HUD.ladderPxPerDegFrac;
  const clip = g.unit * HUD.ladderClipFrac;
  const halfClip = clip / 2;
  const step = HUD.ladderStepDeg;

  ctx.save();
  ctx.beginPath();
  ctx.rect(g.cx - halfClip, g.cy - halfClip, clip, clip);
  ctx.clip();
  ctx.translate(g.cx, g.cy);
  ctx.rotate(-att.roll * DEG);

  ctx.strokeStyle = HUD_COLORS.primary;
  ctx.fillStyle = HUD_COLORS.primary;
  ctx.lineWidth = 1.5;
  ctx.textBaseline = 'middle';
  ctx.font = font(Math.max(10, g.unit * 0.022));

  const centerGap = g.unit * 0.05;
  const base = Math.round(att.pitch / step) * step;

  for (let k = base - 40; k <= base + 40; k += step) {
    if (k < -90 || k > 90) continue;
    const y = (att.pitch - k) * ppd;
    const fade = 1 - Math.pow(clamp(Math.abs(y) / (halfClip * 0.95), 0, 1), 3);
    if (fade <= 0.02) continue;

    if (k === 0) {
      const len = g.unit * 0.3;
      ctx.globalAlpha = fade;
      ctx.setLineDash([]);
      line(ctx, -len, y, -centerGap * 1.4, y);
      line(ctx, centerGap * 1.4, y, len, y);
      continue;
    }

    const major = k % 10 === 0;
    const half = g.unit * (major ? 0.085 : 0.045);
    const tick = g.unit * 0.014 * (k > 0 ? 1 : -1); // toward the horizon
    const x0 = centerGap;
    const x1 = centerGap + half;

    ctx.globalAlpha = fade * (major ? 0.95 : 0.55);
    ctx.setLineDash(k < 0 ? [g.unit * 0.012, g.unit * 0.008] : []);
    line(ctx, -x1, y, -x0, y);
    line(ctx, x0, y, x1, y);
    ctx.setLineDash([]);
    line(ctx, -x1, y, -x1, y + tick);
    line(ctx, x1, y, x1, y + tick);

    if (major) {
      const label = Math.abs(k).toString();
      ctx.textAlign = 'right';
      ctx.fillText(label, -x1 - 6, y);
      ctx.textAlign = 'left';
      ctx.fillText(label, x1 + 6, y);
    }
  }

  ctx.restore();
}

const ROLL_TICKS = [-60, -45, -30, -20, -10, 0, 10, 20, 30, 45, 60];

/** Fixed bank-angle scale with a sky-pointer that tracks roll; amber past HUD.bankAlertDeg. */
export function drawRollScale(ctx: CanvasRenderingContext2D, g: Geometry, att: Attitude): void {
  const r = g.unit * 0.36;
  const alert = Math.abs(att.roll) > HUD.bankAlertDeg;

  ctx.save();
  ctx.translate(g.cx, g.cy);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = HUD_COLORS.primary;

  for (const d of ROLL_TICKS) {
    const major = d % 30 === 0;
    const len = g.unit * (major ? 0.028 : 0.016);
    const a = d * DEG;
    ctx.globalAlpha = major ? 0.9 : 0.5;
    line(ctx, Math.sin(a) * r, -Math.cos(a) * r, Math.sin(a) * (r + len), -Math.cos(a) * (r + len));
  }

  // Sky pointer (rotates opposite to the device roll).
  const p = -att.roll * DEG;
  const s = g.unit * 0.014;
  ctx.globalAlpha = 1;
  ctx.fillStyle = alert ? HUD_COLORS.alert : HUD_COLORS.primary;
  ctx.rotate(p);
  ctx.beginPath();
  ctx.moveTo(0, -r + 2);
  ctx.lineTo(-s, -r + 2 + s * 1.6);
  ctx.lineTo(s, -r + 2 + s * 1.6);
  ctx.closePath();
  ctx.fill();
  ctx.rotate(-p);

  // Numeric attitude readouts, tucked outside the ladder window.
  const fs = Math.max(10, g.unit * 0.022);
  ctx.font = font(fs);
  ctx.textBaseline = 'middle';
  const off = g.unit * HUD.ladderClipFrac * 0.5 + 10;
  ctx.fillStyle = HUD_COLORS.primaryDim;
  ctx.textAlign = 'right';
  ctx.fillText('PITCH', -off, -fs * 0.8);
  ctx.textAlign = 'left';
  ctx.fillText('ROLL', off, -fs * 0.8);

  ctx.font = font(fs * 1.15, 600);
  ctx.fillStyle = HUD_COLORS.primary;
  ctx.textAlign = 'right';
  ctx.fillText(`${att.pitch >= 0 ? '+' : '-'}${Math.abs(att.pitch).toFixed(1)}`, -off, fs * 0.6);
  ctx.textAlign = 'left';
  ctx.fillStyle = alert ? HUD_COLORS.alert : HUD_COLORS.primary;
  const side = Math.abs(att.roll) < 0.5 ? '' : att.roll > 0 ? 'R' : 'L';
  ctx.fillText(`${Math.abs(att.roll).toFixed(1)}${side}`, off, fs * 0.6);
  if (alert) {
    ctx.font = font(fs, 700);
    ctx.fillText('BANK', off, fs * 2);
  }

  ctx.restore();
}

/** Screen areas occupied by the PITCH / ROLL readouts, so target labels avoid them. */
export function attitudeReadoutRects(g: Geometry): Rect[] {
  const fs = Math.max(10, g.unit * 0.022);
  const off = g.unit * HUD.ladderClipFrac * 0.5 + 10;
  const w = fs * 5;
  const y = g.cy - fs * 1.5;
  const h = fs * 4;
  return [
    { x: g.cx - off - w, y, w, h },
    { x: g.cx + off, y, w, h },
  ];
}

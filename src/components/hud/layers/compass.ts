import { HUD, HUD_COLORS } from '../../../config/hud';
import { pad } from '../../../lib/math';
import type { HeadingSource } from '../../../types/telemetry';
import { font, line, type Geometry } from './common';

const CARDINAL_LABELS: Record<number, string> = {
  0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW', 360: 'N',
};

/**
 * Top heading tape, 000°–359°. Ticks every 5°, labels every 15° (cardinals
 * bold), edges fade out quadratically, boxed digital heading on top.
 */
export function drawCompass(
  ctx: CanvasRenderingContext2D,
  g: Geometry,
  heading: number,
  source: HeadingSource,
): void {
  // Narrow (portrait) screens: drop the tape below the corner readouts and widen it.
  const narrow = g.w < 640;
  const tapeW = narrow ? g.w * 0.86 : Math.min(g.w * 0.6, g.unit * 1.05, 720);
  const half = tapeW / 2;
  const span = HUD.compassSpanDeg;
  const ppd = tapeW / span;
  const fs = Math.max(10, g.unit * 0.022);
  const boxH = fs * 1.9;
  const top = g.top + (narrow ? 66 : 10);
  const baseY = top + boxH + fs * 2.2; // tick baseline

  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = HUD_COLORS.primary;
  ctx.fillStyle = HUD_COLORS.primary;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';

  const start = Math.floor((heading - span / 2) / 5) * 5;
  for (let d = start; d <= heading + span / 2; d += 5) {
    const x = g.cx + (d - heading) * ppd;
    const n = Math.abs(x - g.cx) / half;
    if (n > 1) continue;
    const fade = 1 - n * n;
    const deg = ((d % 360) + 360) % 360;
    const major = deg % 15 === 0;

    ctx.globalAlpha = fade * (major ? 1 : 0.55);
    line(ctx, x, baseY, x, baseY - (major ? fs * 0.75 : fs * 0.4));

    if (major && Math.abs(x - g.cx) > fs * 2.2) {
      const card = CARDINAL_LABELS[deg];
      ctx.font = card ? font(fs * 1.05, 700) : font(fs * 0.9);
      ctx.fillText(card ?? pad(deg, 3), x, baseY - fs * 0.95);
    }
  }

  // Centre caret under the tape.
  ctx.globalAlpha = 1;
  const c = fs * 0.5;
  ctx.beginPath();
  ctx.moveTo(g.cx, baseY + 3);
  ctx.lineTo(g.cx - c, baseY + 3 + c * 1.3);
  ctx.lineTo(g.cx + c, baseY + 3 + c * 1.3);
  ctx.closePath();
  ctx.fill();

  // Digital heading box.
  const boxW = fs * 5.2;
  ctx.lineWidth = 1.5;
  ctx.strokeRect(Math.round(g.cx - boxW / 2) + 0.5, Math.round(top) + 0.5, Math.round(boxW), Math.round(boxH));
  ctx.font = font(fs * 1.35, 700);
  ctx.textBaseline = 'middle';
  ctx.fillText(`${pad(Math.round(heading) % 360, 3)}°`, g.cx, top + boxH / 2 + 1);

  // Heading source tag.
  ctx.font = font(fs * 0.75, 600);
  ctx.textAlign = 'left';
  ctx.fillStyle = source === 'MAG' || source === 'GPS' ? HUD_COLORS.primaryDim : HUD_COLORS.alert;
  ctx.fillText(source, g.cx + boxW / 2 + 8, top + boxH / 2 + 1);

  ctx.restore();
}

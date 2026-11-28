import { HUD_COLORS } from '../../../config/hud';
import { crisp, line, type Geometry } from './common';

/**
 * Boresight reticle: open cross with a centre gap and a faint ring.
 * Deliberately thin — it must never hide what's directly ahead.
 */
export function drawReticle(ctx: CanvasRenderingContext2D, g: Geometry): void {
  const x = crisp(g.cx);
  const y = crisp(g.cy);
  const inner = g.unit * 0.012;
  const outer = g.unit * 0.03;

  ctx.save();
  ctx.strokeStyle = HUD_COLORS.primary;
  ctx.fillStyle = HUD_COLORS.primary;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.95;

  line(ctx, x - outer, y, x - inner, y);
  line(ctx, x + inner, y, x + outer, y);
  line(ctx, x, y - outer, x, y - inner);
  line(ctx, x, y + inner, x, y + outer);

  ctx.beginPath();
  ctx.arc(x, y, 1.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.28;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, g.unit * 0.055, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

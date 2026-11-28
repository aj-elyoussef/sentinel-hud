import { HUD_FONT } from '../../../config/hud';

/** Per-frame viewport geometry, in CSS pixels (the context is pre-scaled by DPR). */
export interface Geometry {
  w: number;
  h: number;
  cx: number;
  cy: number;
  /** min(w, h) — every layer sizes itself from this so it scales across displays. */
  unit: number;
  /** Top safe inset (notches / glasses frame). */
  top: number;
}

export const font = (px: number, weight = 500): string => `${weight} ${Math.round(px)}px ${HUD_FONT}`;

export function line(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** Crisp 1px strokes: snap a coordinate to the half-pixel grid. */
export const crisp = (v: number): number => Math.round(v) + 0.5;

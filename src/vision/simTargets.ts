import type { Detection } from '../types/telemetry';

interface SimDef {
  cls: string;
  /** Lissajous amplitudes (fraction of frame) and frequencies (rad/s). */
  ax: number;
  ay: number;
  fx: number;
  fy: number;
  phase: number;
  /** Box size as fraction of frame height. */
  size: number;
  aspect: number;
  score: number;
}

const DEFS: readonly SimDef[] = [
  { cls: 'person', ax: 0.34, ay: 0.12, fx: 0.11, fy: 0.23, phase: 0.4, size: 0.34, aspect: 0.42, score: 0.91 },
  { cls: 'car', ax: 0.4, ay: 0.06, fx: 0.07, fy: 0.19, phase: 2.1, size: 0.18, aspect: 1.9, score: 0.84 },
  { cls: 'bicycle', ax: 0.28, ay: 0.16, fx: 0.15, fy: 0.12, phase: 4.2, size: 0.16, aspect: 1.3, score: 0.72 },
  { cls: 'truck', ax: 0.42, ay: 0.05, fx: 0.05, fy: 0.17, phase: 5.3, size: 0.24, aspect: 1.7, score: 0.78 },
  { cls: 'dog', ax: 0.3, ay: 0.2, fx: 0.19, fy: 0.29, phase: 1.3, size: 0.12, aspect: 1.25, score: 0.66 },
];

/**
 * Synthetic detections for Demo / Offline Mode (and as a fallback when the
 * camera or model is unavailable). Targets drift on Lissajous paths and enter
 * / leave the scene on staggered cycles, emitted at ~15 Hz just like the real
 * detector so the tracker and renderer exercise identical code paths.
 */
export class SimTargetFeed {
  private clock = 0;
  private accum = 0;

  tick(dt: number, w: number, h: number): { dets: Detection[]; inferenceMs: number } | null {
    this.clock += dt;
    this.accum += dt;
    if (this.accum < 0.066 || w === 0 || h === 0) return null;
    this.accum = 0;
    const t = this.clock;

    const dets: Detection[] = [];
    DEFS.forEach((d, i) => {
      if (Math.sin(t * 0.09 + i * 1.7) < -0.55) return; // off-scene for part of its cycle
      const bh = h * d.size * (1 + 0.07 * Math.sin(t * 0.9 + i));
      const bw = bh * d.aspect;
      const cx = w * (0.5 + d.ax * Math.sin(t * d.fx + d.phase));
      const cy = h * (0.56 + d.ay * Math.sin(t * d.fy + d.phase * 1.7));
      dets.push({
        cls: d.cls,
        score: Math.min(0.99, d.score + 0.05 * Math.sin(t * 1.9 + i)),
        box: { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh },
      });
    });
    return { dets, inferenceMs: 16 + Math.random() * 9 };
  }
}

import { HUD } from '../config/hud';
import { smoothK } from '../lib/math';
import type { BBox, Detection, Track } from '../types/telemetry';

const iou = (a: BBox, b: BBox): number => {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
};

/**
 * Lightweight greedy IoU tracker. Gives detections stable IDs (T-01, T-02…)
 * and a smoothed display box, so 10–15 Hz detections render as continuous
 * 60 fps motion instead of flicker.
 */
export class TargetTracker {
  private tracks: Track[] = [];
  private nextId = 1;

  get list(): Track[] {
    return this.tracks;
  }

  update(dets: readonly Detection[], now: number): void {
    const unmatched = new Set(this.tracks);
    // Highest-confidence detections claim tracks first.
    const sorted = [...dets].sort((a, b) => b.score - a.score);

    for (const d of sorted) {
      let best: Track | null = null;
      let bestIou: number = HUD.trackIou;
      for (const t of unmatched) {
        if (t.cls !== d.cls) continue;
        const v = iou(t.box, d.box);
        if (v > bestIou) {
          bestIou = v;
          best = t;
        }
      }
      if (best) {
        unmatched.delete(best);
        best.box = { ...d.box };
        best.score = best.score * 0.6 + d.score * 0.4;
        best.lastSeen = now;
      } else {
        this.tracks.push({
          ...d,
          box: { ...d.box },
          display: { ...d.box },
          id: this.nextId,
          born: now,
          lastSeen: now,
        });
        this.nextId = (this.nextId % 99) + 1;
      }
    }
    this.tracks = this.tracks.filter((t) => now - t.lastSeen < HUD.trackTtlMs);
  }

  /** Per-frame interpolation of display boxes toward the latest measurement. */
  smooth(dt: number, now: number): void {
    const k = smoothK(HUD.boxSmoothing, dt);
    for (const t of this.tracks) {
      t.display.x += (t.box.x - t.display.x) * k;
      t.display.y += (t.box.y - t.display.y) * k;
      t.display.w += (t.box.w - t.display.w) * k;
      t.display.h += (t.box.h - t.display.h) * k;
    }
    if (this.tracks.some((t) => now - t.lastSeen >= HUD.trackTtlMs)) {
      this.tracks = this.tracks.filter((t) => now - t.lastSeen < HUD.trackTtlMs);
    }
  }

  clear(): void {
    this.tracks = [];
    this.nextId = 1;
  }
}

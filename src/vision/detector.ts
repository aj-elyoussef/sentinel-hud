import type { ObjectDetection } from '@tensorflow-models/coco-ssd';
import { HUD } from '../config/hud';
import { HudError } from '../core/errors';
import type { Detection } from '../types/telemetry';

export type DetectionHandler = (dets: Detection[], inferenceMs: number, frameW: number, frameH: number) => void;

/**
 * Client-side COCO-SSD (lite MobileNet v2) object detection.
 *
 * TensorFlow.js (~1 MB gz) is dynamic-imported, so Demo Mode and the initial
 * paint never pay for it. Inference is self-scheduling: the next frame is only
 * queued after the previous one resolves, capped at HUD.cvMinIntervalMs, so a
 * slow GPU degrades detection rate — never the 60 fps render loop.
 */
export class VisionEngine {
  private model: ObjectDetection | null = null;
  private loading: Promise<void> | null = null;
  private timer = 0;
  private active = false;
  backend = '';

  get ready(): boolean {
    return this.model !== null;
  }

  load(): Promise<void> {
    if (this.model) return Promise.resolve();
    this.loading ??= (async () => {
      try {
        const tf = await import('@tensorflow/tfjs');
        const webgl = await tf.setBackend('webgl').catch(() => false);
        if (!webgl) await tf.setBackend('cpu');
        await tf.ready();
        this.backend = tf.getBackend().toUpperCase();
        const cocoSsd = await import('@tensorflow-models/coco-ssd');
        this.model = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
      } catch (err) {
        this.loading = null;
        throw new HudError('CV_MODEL_FAIL', String(err));
      }
    })();
    return this.loading;
  }

  start(video: HTMLVideoElement, onDetections: DetectionHandler, onError: (code: string) => void): void {
    if (!this.model) throw new HudError('CV_NOT_LOADED');
    this.stop();
    this.active = true;
    const model = this.model;

    const loop = async (): Promise<void> => {
      if (!this.active) return;
      let elapsed = 0;
      if (video.readyState >= 2 && video.videoWidth > 0) {
        const t0 = performance.now();
        try {
          const preds = await model.detect(video, HUD.cvMaxDetections, HUD.cvMinScore);
          elapsed = performance.now() - t0;
          if (!this.active) return;
          onDetections(
            preds.map((p) => ({
              cls: p.class,
              score: p.score,
              box: { x: p.bbox[0], y: p.bbox[1], w: p.bbox[2], h: p.bbox[3] },
            })),
            elapsed,
            video.videoWidth,
            video.videoHeight,
          );
        } catch {
          onError('CV_INFERENCE_FAULT');
        }
      }
      this.timer = window.setTimeout(() => void loop(), Math.max(0, HUD.cvMinIntervalMs - elapsed));
    };
    void loop();
  }

  stop(): void {
    this.active = false;
    window.clearTimeout(this.timer);
  }
}

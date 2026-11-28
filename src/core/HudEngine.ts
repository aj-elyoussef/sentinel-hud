import { initAiStatus } from '../ai/assistant';
import { startBattery } from '../sensors/battery';
import { startGeolocation } from '../sensors/geolocation';
import { requestOrientationPermission, startOrientation } from '../sensors/orientation';
import { AttitudeSimulator } from '../sensors/simulator';
import type { HudMode } from '../types/telemetry';
import { startCamera, stopCamera } from '../vision/camera';
import { VisionEngine } from '../vision/detector';
import { SimTargetFeed } from '../vision/simTargets';
import { TargetTracker } from '../vision/tracker';
import { errorCode } from './errors';
import { bus } from './TelemetryBus';

/**
 * Orchestrates every subsystem for one session (LIVE or DEMO).
 *
 * Each subsystem starts independently and degrades on its own — a denied
 * camera never blocks the compass, a missing API key never blocks vision.
 * A generation counter discards results from async work (camera prompt,
 * model download) that completes after the mode has changed.
 */
export class HudEngine {
  readonly sim = new AttitudeSimulator();
  readonly tracker = new TargetTracker();
  private readonly simFeed = new SimTargetFeed();
  private readonly vision = new VisionEngine();

  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private cleanups: Array<() => void> = [];
  private useSimTargets = true;
  private generation = 0;
  mode: HudMode = 'DEMO';

  attachVideo(video: HTMLVideoElement | null): void {
    this.video = video;
  }

  /** Must be invoked from a user gesture in LIVE mode (iOS sensor + camera prompts). */
  async start(mode: HudMode): Promise<void> {
    this.stop();
    const gen = ++this.generation;
    this.mode = mode;
    const live = mode === 'LIVE';

    // First await in the gesture handler — iOS requires it.
    if (live) await requestOrientationPermission();
    if (gen !== this.generation) return;

    bus.resetSensors();
    this.sim.attach();
    this.cleanups.push(() => this.sim.detach());
    this.cleanups.push(startOrientation(this.sim, live));
    this.cleanups.push(startGeolocation(live));
    this.cleanups.push(startBattery(live));
    initAiStatus(mode);

    if (live) void this.startVision(gen);
    else this.fallbackToSimTargets('CAM_SIM // DEMO_MODE', 'CV_SIM // SYNTH_TARGETS', 'SIM');
  }

  stop(): void {
    this.generation++;
    this.cleanups.forEach((c) => c());
    this.cleanups = [];
    this.vision.stop();
    stopCamera(this.stream, this.video);
    this.stream = null;
    this.tracker.clear();
    bus.t.tracks = [];
    bus.t.lockId = null;
  }

  /** Per-frame update, driven by the canvas render loop. */
  tick(dt: number, viewW: number, viewH: number, now: number): void {
    this.sim.tick(dt);
    if (this.useSimTargets) {
      const out = this.simFeed.tick(dt, viewW, viewH);
      if (out) {
        bus.t.frame = { w: viewW, h: viewH, source: 'SIM' };
        bus.t.cvMs = out.inferenceMs;
        this.tracker.update(out.dets, now);
      }
    }
    this.tracker.smooth(dt, now);
    bus.t.tracks = this.tracker.list;
  }

  private fallbackToSimTargets(camCode: string, cvCode: string, camState: 'SIM' | 'OFFLINE'): void {
    this.useSimTargets = true;
    bus.setStatus('CAM', camState, camCode);
    bus.setStatus('CV', 'SIM', cvCode);
  }

  private async startVision(gen: number): Promise<void> {
    this.useSimTargets = false;
    const video = this.video;
    if (!video) {
      this.fallbackToSimTargets('CAM_NO_SURFACE // SIM_TARGETS', 'CV_SIM // SYNTH_TARGETS', 'OFFLINE');
      return;
    }

    bus.setStatus('CAM', 'INIT', 'CAM_ACQUIRING');
    try {
      const stream = await startCamera(video);
      if (gen !== this.generation) {
        stopCamera(stream, video);
        return;
      }
      this.stream = stream;
      bus.setStatus('CAM', 'ONLINE', `CAM_LIVE // ${video.videoWidth}x${video.videoHeight}`);
    } catch (err) {
      if (gen !== this.generation) return;
      this.fallbackToSimTargets(`${errorCode(err, 'CAM_FAULT')} // SIM_TARGETS`, 'CV_SIM // SYNTH_TARGETS', 'OFFLINE');
      return;
    }

    bus.setStatus('CV', 'INIT', 'CV_MODEL_LOADING');
    try {
      await this.vision.load();
    } catch (err) {
      if (gen !== this.generation) return;
      this.useSimTargets = true;
      bus.setStatus('CV', 'OFFLINE', `${errorCode(err, 'CV_MODEL_FAIL')} // SIM_TARGETS`);
      return;
    }
    if (gen !== this.generation) return;

    const cvCode = `COCO-SSD // ${this.vision.backend}`;
    bus.setStatus('CV', 'ONLINE', cvCode);
    this.vision.start(
      video,
      (dets, ms, w, h) => {
        bus.setStatus('CV', 'ONLINE', cvCode); // no-op unless recovering from a fault
        bus.t.cvMs = ms;
        bus.t.frame = { w, h, source: 'CAMERA' };
        this.tracker.update(dets, performance.now());
      },
      (code) => bus.setStatus('CV', 'OFFLINE', `${code} // RETRYING`),
    );
  }
}

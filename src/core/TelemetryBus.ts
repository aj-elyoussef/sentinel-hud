import { HUD } from '../config/hud';
import { wrap360 } from '../lib/math';
import type {
  HeadingSource,
  LinkState,
  StatusMap,
  Subsystem,
  Telemetry,
} from '../types/telemetry';

type Listener = () => void;

const HEADING_PRIORITY: readonly HeadingSource[] = ['MAG', 'GPS', 'REL', 'SIM'];

const HEADING_STATUS: Record<HeadingSource, { state: LinkState; code: string }> = {
  MAG: { state: 'ONLINE', code: 'MAG_LOCK' },
  GPS: { state: 'ONLINE', code: 'MAG_OFFLINE // GPS_COURSE' },
  REL: { state: 'SIM', code: 'MAG_UNCAL // REL_HEADING' },
  SIM: { state: 'SIM', code: 'MAG_OFFLINE // SIM_SWEEP' },
};

const initialTelemetry = (): Telemetry => ({
  pitch: 0,
  roll: 0,
  heading: 0,
  orientSource: 'SIM',
  headingSource: 'SIM',
  lat: null,
  lon: null,
  accuracyM: null,
  speedMs: null,
  gpsSource: 'NONE',
  batteryPct: null,
  charging: null,
  fps: 60,
  cvMs: null,
  aiMs: null,
  frame: { w: 0, h: 0, source: 'NONE' },
  tracks: [],
  lockId: null,
});

const initialStatus = (): StatusMap => ({
  ORIENT: { state: 'INIT', code: 'GYRO_STANDBY' },
  COMPASS: { state: 'INIT', code: 'MAG_STANDBY' },
  GPS: { state: 'INIT', code: 'GPS_STANDBY' },
  BATT: { state: 'INIT', code: 'BATT_STANDBY' },
  CAM: { state: 'INIT', code: 'CAM_STANDBY' },
  CV: { state: 'INIT', code: 'CV_STANDBY' },
  AI: { state: 'INIT', code: 'AI_STANDBY' },
  VOICE: { state: 'INIT', code: 'VOICE_STANDBY' },
});

/**
 * The telemetry bus is the seam between hardware and pixels.
 *
 * - `t` is a *mutable* hot-path object written by sensors and read by the
 *   60 fps canvas loop. No React state, no allocation per frame.
 * - Subsystem status is immutable + versioned and exposed through
 *   `subscribeStatus` / `getStatus`, which plug directly into
 *   React's `useSyncExternalStore`.
 */
class TelemetryBus {
  readonly t: Telemetry = initialTelemetry();

  private status: StatusMap = initialStatus();
  private readonly statusListeners = new Set<Listener>();
  private readonly headingStamp: Record<HeadingSource, number> = { MAG: 0, GPS: 0, REL: 0, SIM: 0 };
  private headingOwner: HeadingSource | null = null;

  // ── Status ────────────────────────────────────────────────────────────────
  setStatus(sys: Subsystem, state: LinkState, code: string): void {
    const prev = this.status[sys];
    if (prev.state === state && prev.code === code) return;
    this.status = { ...this.status, [sys]: { state, code } };
    this.statusListeners.forEach((l) => l());
  }

  readonly getStatus = (): StatusMap => this.status;

  readonly subscribeStatus = (l: Listener): (() => void) => {
    this.statusListeners.add(l);
    return () => this.statusListeners.delete(l);
  };

  // ── Heading arbitration ───────────────────────────────────────────────────
  /**
   * Several sources can propose a heading every frame. The freshest
   * highest-priority source wins (MAG > GPS course > relative alpha > SIM),
   * and a source is dropped once it goes stale.
   */
  offerHeading(deg: number, src: HeadingSource): void {
    const now = performance.now();
    this.headingStamp[src] = now;
    for (const s of HEADING_PRIORITY) {
      if (now - this.headingStamp[s] > HUD.headingStaleMs) continue;
      if (s !== src) return; // a better, fresh source owns the heading
      this.t.heading = wrap360(deg);
      if (this.headingOwner !== src) {
        this.headingOwner = src;
        this.t.headingSource = src;
        const st = HEADING_STATUS[src];
        this.setStatus('COMPASS', st.state, st.code);
      }
      return;
    }
  }

  // ── Lifecycle ─────────────────────────────────────────────────────────────
  /** Clear sensor-derived values between LIVE/DEMO restarts. */
  resetSensors(): void {
    const keepFps = this.t.fps;
    Object.assign(this.t, initialTelemetry(), { fps: keepFps });
    (Object.keys(this.headingStamp) as HeadingSource[]).forEach((k) => (this.headingStamp[k] = 0));
    this.headingOwner = null;
    // Voice input lives for the whole app session, not per mode — keep it.
    this.status = { ...initialStatus(), VOICE: this.status.VOICE };
    this.statusListeners.forEach((l) => l());
  }

  /** Shallow copy for low-frequency consumers (DOM readouts, AI context). */
  snapshot(): Telemetry {
    return { ...this.t, frame: { ...this.t.frame }, tracks: this.t.tracks.slice() };
  }
}

export const bus = new TelemetryBus();
export type { TelemetryBus };

/** Shared domain types for the telemetry bus, vision pipeline and assistant. */

export type HudMode = 'LIVE' | 'DEMO';

export type Subsystem = 'ORIENT' | 'COMPASS' | 'GPS' | 'BATT' | 'CAM' | 'CV' | 'AI' | 'VOICE';

/** INIT = acquiring, ONLINE = real hardware, SIM = simulated fallback, OFFLINE = unavailable. */
export type LinkState = 'INIT' | 'ONLINE' | 'SIM' | 'OFFLINE';

export interface SubsystemStatus {
  state: LinkState;
  /** Short machine-style HUD code, e.g. `GYRO_OFFLINE // SIM_ACTIVE`. */
  code: string;
}

export type StatusMap = Record<Subsystem, SubsystemStatus>;

/** Priority order matters: MAG > GPS > REL > SIM (see TelemetryBus.offerHeading). */
export type HeadingSource = 'MAG' | 'GPS' | 'REL' | 'SIM';

export interface BBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Detection {
  cls: string;
  score: number;
  /** Box in source-frame pixels (camera video or simulated frame). */
  box: BBox;
}

export interface Track extends Detection {
  id: number;
  /** Smoothed box used for rendering. */
  display: BBox;
  born: number;
  lastSeen: number;
}

export interface FrameInfo {
  w: number;
  h: number;
  source: 'CAMERA' | 'SIM' | 'NONE';
}

export interface Telemetry {
  /** Degrees, + nose up. */
  pitch: number;
  /** Degrees, + right side down. */
  roll: number;
  /** Degrees true/magnetic, 0..360. */
  heading: number;
  orientSource: 'IMU' | 'SIM';
  headingSource: HeadingSource;

  lat: number | null;
  lon: number | null;
  accuracyM: number | null;
  speedMs: number | null;
  gpsSource: 'GNSS' | 'SIM' | 'NONE';

  batteryPct: number | null;
  charging: boolean | null;

  fps: number;
  /** Last object-detection inference time (ms). */
  cvMs: number | null;
  /** Last assistant round-trip latency (ms). */
  aiMs: number | null;

  frame: FrameInfo;
  tracks: Track[];
  /** Track nearest the boresight, if inside the lock radius. */
  lockId: number | null;
}

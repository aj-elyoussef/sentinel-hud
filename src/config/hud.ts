/**
 * Single source of truth for HUD optics, timing and thresholds.
 * Tuning the display for a specific waveguide or windshield should only
 * require edits in this file.
 */

export const HUD_COLORS = {
  /** Pure black — emits no light on OLED / additive waveguide displays (reads as transparent). */
  bg: '#000000',
  /** Primary telemetry. */
  primary: '#00F0FF',
  primaryDim: 'rgba(0, 240, 255, 0.55)',
  primaryFaint: 'rgba(0, 240, 255, 0.22)',
  /** Alerts, locks and degraded-sensor codes. */
  alert: '#FFB000',
} as const;

export const HUD_FONT =
  'ui-monospace, "SF Mono", "JetBrains Mono", "Cascadia Mono", Menlo, Consolas, monospace';

export const HUD = {
  // ── Optics ────────────────────────────────────────────────────────────────
  /** Degrees of heading visible across the compass tape. */
  compassSpanDeg: 90,
  /** Pixels-per-degree on the pitch ladder, as a fraction of min(viewport w, h). */
  ladderPxPerDegFrac: 0.019,
  ladderStepDeg: 5,
  /** Ladder clip window (fraction of min(w, h)). */
  ladderClipFrac: 0.62,
  /** Assumed horizontal field of view of the camera, used for target bearings. */
  cameraHfovDeg: 62,

  // ── Motion ────────────────────────────────────────────────────────────────
  /** Critically-damped smoothing rate for attitude (1/s). Higher = snappier. */
  attitudeSmoothing: 9,
  /** Bounding-box smoothing rate (1/s) — interpolates ~10–15 Hz detections to 60 fps. */
  boxSmoothing: 14,

  // ── Targeting ─────────────────────────────────────────────────────────────
  /** Boresight lock radius as a fraction of min(w, h). */
  lockRadiusFrac: 0.2,
  /** Central clear zone kept free of labels. */
  clearZoneFrac: 0.11,
  bankAlertDeg: 45,

  // ── Computer vision ───────────────────────────────────────────────────────
  cvMinIntervalMs: 66, // ≤ ~15 Hz inference keeps the render thread at 60 fps
  cvMinScore: 0.5,
  cvMaxDetections: 8,
  trackTtlMs: 650,
  trackIou: 0.25,

  // ── Sensors ───────────────────────────────────────────────────────────────
  sensorTimeoutMs: 1600,
  headingStaleMs: 2000,
  lowBatteryPct: 20,
  /** Simulated GNSS origin (Adelaide CBD). */
  simHome: { lat: -34.9285, lon: 138.6007 },

  // ── Assistant ─────────────────────────────────────────────────────────────
  aiMaxWords: 15,
  aiMaxTokens: 64,
  aiTimeoutMs: 8000,
  readoutHoldMs: 9000,
  wakeWord: 'sentinel',
  wakeArmMs: 6000,
} as const;

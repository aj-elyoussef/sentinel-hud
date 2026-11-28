import { HUD } from '../config/hud';
import { bus } from '../core/TelemetryBus';
import type { CompassOrientationEvent, PermissionGated } from '../types/browser-apis';
import { computeAttitude } from './attitudeMath';
import type { AttitudeSimulator } from './simulator';

const noop = (): void => {};

/**
 * iOS 13+ gates motion sensors behind a permission prompt that may only be
 * requested from a user gesture. Call this *first* inside the click handler,
 * before any other `await`.
 */
export async function requestOrientationPermission(): Promise<boolean> {
  if (typeof DeviceOrientationEvent === 'undefined') return false;
  const gated = DeviceOrientationEvent as unknown as PermissionGated;
  if (typeof gated.requestPermission !== 'function') return true;
  try {
    return (await gated.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

/**
 * Starts the IMU/magnetometer feed, falling back to the simulator with a clear
 * status code if no valid reading arrives within `HUD.sensorTimeoutMs`.
 * Returns a cleanup function.
 */
export function startOrientation(sim: AttitudeSimulator, live: boolean): () => void {
  const fallback = (code: string): void => {
    sim.driveAttitude = true;
    bus.t.orientSource = 'SIM';
    bus.setStatus('ORIENT', 'SIM', `${code} // SIM_ACTIVE`);
  };

  if (!live) {
    fallback('DEMO_MODE');
    return noop;
  }
  if (typeof window === 'undefined' || typeof DeviceOrientationEvent === 'undefined') {
    fallback('GYRO_UNSUPPORTED');
    return noop;
  }

  bus.setStatus('ORIENT', 'INIT', 'GYRO_ACQUIRING');
  let locked = false;

  // Android Chrome fires a true-north "absolute" event; prefer it when present.
  const eventName = 'ondeviceorientationabsolute' in window ? 'deviceorientationabsolute' : 'deviceorientation';

  const handler = (ev: Event): void => {
    const e = ev as CompassOrientationEvent;
    if (e.beta == null || e.gamma == null) return; // desktop browsers fire empty events

    if (!locked) {
      locked = true;
      sim.driveAttitude = false;
      bus.t.orientSource = 'IMU';
      bus.setStatus('ORIENT', 'ONLINE', 'IMU_LOCK');
    }

    const angle = screen.orientation?.angle ?? 0;
    const att = computeAttitude(e.alpha ?? 0, e.beta, e.gamma, angle);
    bus.t.pitch = att.pitch;
    bus.t.roll = att.roll;

    if (typeof e.webkitCompassHeading === 'number' && !Number.isNaN(e.webkitCompassHeading)) {
      bus.offerHeading(e.webkitCompassHeading, 'MAG'); // iOS true heading
    } else if (e.alpha != null) {
      bus.offerHeading(att.heading, e.absolute || eventName === 'deviceorientationabsolute' ? 'MAG' : 'REL');
    }
  };

  window.addEventListener(eventName, handler);
  const timer = window.setTimeout(() => {
    if (!locked) fallback('GYRO_OFFLINE');
  }, HUD.sensorTimeoutMs);

  return () => {
    window.clearTimeout(timer);
    window.removeEventListener(eventName, handler);
  };
}

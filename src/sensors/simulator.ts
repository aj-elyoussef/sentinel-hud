import { bus } from '../core/TelemetryBus';
import { clamp, wrap360 } from '../lib/math';

const isTyping = (e: KeyboardEvent): boolean => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

/**
 * Desktop fallback for the IMU and magnetometer.
 *
 *  Mouse      Y → pitch, X → roll
 *  ↑ / ↓      trim pitch          ← / →  trim roll
 *  Q / E      yaw left / right    R      reset attitude
 *
 * With no input it performs a gentle idle sway and a slow 6°/s heading sweep,
 * so a cloned repo "comes alive" immediately.
 */
export class AttitudeSimulator {
  /** Set by the orientation service when the real IMU is unavailable. */
  driveAttitude = true;

  private mx = 0;
  private my = 0;
  private mouseActive = false;
  private pitchTrim = 0;
  private rollTrim = 0;
  private heading = 0;
  private manualYawUntil = 0;
  private clock = 0;
  private readonly keys = new Set<string>();
  private attached = false;

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    this.heading = bus.t.heading;
    window.addEventListener('pointermove', this.onPointer);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener('pointermove', this.onPointer);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.keys.clear();
  }

  /** Called once per rendered frame. */
  tick(dt: number): void {
    this.clock += dt;
    const now = performance.now();

    if (this.driveAttitude) {
      const k = this.keys;
      if (k.has('ArrowUp')) this.pitchTrim += 22 * dt;
      if (k.has('ArrowDown')) this.pitchTrim -= 22 * dt;
      if (k.has('ArrowRight')) this.rollTrim += 35 * dt;
      if (k.has('ArrowLeft')) this.rollTrim -= 35 * dt;
      this.pitchTrim = clamp(this.pitchTrim, -60, 60);
      this.rollTrim = clamp(this.rollTrim, -80, 80);

      const swayP = this.mouseActive ? 0 : Math.sin(this.clock * 0.41) * 2.5;
      const swayR = this.mouseActive ? 0 : Math.sin(this.clock * 0.27) * 5;
      bus.t.pitch = clamp(-this.my * 25 + this.pitchTrim + swayP, -89, 89);
      bus.t.roll = clamp(this.mx * 35 + this.rollTrim + swayR, -90, 90);
    }

    // Heading is always *offered*; the bus only accepts it when no real
    // magnetometer / GPS course is fresher.
    const yawL = this.keys.has('KeyQ');
    const yawR = this.keys.has('KeyE');
    if (yawL || yawR) {
      this.heading += (yawR ? 45 : -45) * dt;
      this.manualYawUntil = now + 3000;
    } else if (now > this.manualYawUntil) {
      this.heading += 6 * dt;
    }
    this.heading = wrap360(this.heading);
    bus.offerHeading(this.heading, 'SIM');
  }

  private readonly onPointer = (e: PointerEvent): void => {
    if (e.pointerType !== 'mouse') return;
    this.mx = clamp((e.clientX / window.innerWidth) * 2 - 1, -1, 1);
    this.my = clamp((e.clientY / window.innerHeight) * 2 - 1, -1, 1);
    this.mouseActive = true;
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (isTyping(e)) return;
    if (e.code.startsWith('Arrow')) e.preventDefault();
    if (e.code === 'KeyR') {
      this.pitchTrim = 0;
      this.rollTrim = 0;
      this.mx = 0;
      this.my = 0;
      this.mouseActive = false;
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private readonly onBlur = (): void => this.keys.clear();
}

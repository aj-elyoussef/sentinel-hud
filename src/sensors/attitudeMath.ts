import { DEG, clamp, wrap360 } from '../lib/math';

export interface Attitude {
  pitch: number;
  roll: number;
  heading: number;
}

/**
 * Convert W3C DeviceOrientation Euler angles (Z-X'-Y'' intrinsic: alpha, beta,
 * gamma) into the attitude of the *rear camera's line of sight* — which is what
 * a see-through HUD needs, and which stays well-conditioned when the phone or
 * glasses are held upright (where raw beta/gamma gimbal-lock).
 *
 * World frame: East-North-Up. Device frame: +X right, +Y top, +Z out of screen.
 * The rear camera looks along device −Z.
 *
 * @param screenAngle `screen.orientation.angle` (0, 90, 180, 270) so roll stays
 *                    correct in landscape.
 */
export function computeAttitude(
  alpha: number,
  beta: number,
  gamma: number,
  screenAngle = 0,
): Attitude {
  const a = alpha * DEG;
  const b = beta * DEG;
  const g = gamma * DEG;
  const cA = Math.cos(a), sA = Math.sin(a);
  const cB = Math.cos(b), sB = Math.sin(b);
  const cG = Math.cos(g), sG = Math.sin(g);

  // Camera forward = −(third column of R = Rz(α)·Rx(β)·Ry(γ)).
  const fE = -(cA * sG + cG * sA * sB);
  const fN = -(sA * sG - cA * cG * sB);
  const fU = -cB * cG;

  const pitch = Math.asin(clamp(fU, -1, 1)) / DEG;
  const heading = wrap360(Math.atan2(fE, fN) / DEG);

  // "Up" components of the device X and Y axes, rotated into screen axes.
  const xU = -cB * sG;
  const yU = sB;
  const t = screenAngle * DEG;
  const screenXU = Math.cos(t) * xU - Math.sin(t) * yU;
  const screenYU = Math.sin(t) * xU + Math.cos(t) * yU;
  const roll = Math.atan2(-screenXU, screenYU) / DEG;

  return { pitch, roll, heading };
}

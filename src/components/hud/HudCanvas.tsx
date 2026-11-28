import { useEffect, useRef } from 'react';
import { bus } from '../../core/TelemetryBus';
import type { HudEngine } from '../../core/HudEngine';
import { HUD } from '../../config/hud';
import { angleDelta, smoothK, wrap360 } from '../../lib/math';
import type { Attitude } from '../../sensors/attitudeMath';
import type { Geometry } from './layers/common';
import { drawCompass } from './layers/compass';
import { attitudeReadoutRects, drawHorizon, drawRollScale } from './layers/horizon';
import { drawReticle } from './layers/reticle';
import { drawTargets, findLock } from './layers/targets';

interface Props {
  engine: HudEngine;
}

/** Resolve env(safe-area-inset-top) to pixels via a throwaway probe element. */
const safeTop = (): number => {
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px)';
  document.body.appendChild(probe);
  const px = Number.parseFloat(getComputedStyle(probe).paddingTop) || 0;
  probe.remove();
  return px;
};

/**
 * The single 60 fps vector compositor.
 *
 * One <canvas>, one requestAnimationFrame loop, zero React re-renders per
 * frame: sensors write to the mutable telemetry bus, this loop reads it,
 * smooths it, and draws every vector layer in a fixed order (targets under
 * avionics so symbology always stays legible).
 */
export function HudCanvas({ engine }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d', { alpha: true, desynchronized: true });
    if (!canvas || !ctx) return;

    const g: Geometry = { w: 0, h: 0, cx: 0, cy: 0, unit: 0, top: 0 };
    let dpr = 1;
    const resize = (): void => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      g.w = canvas.clientWidth;
      g.h = canvas.clientHeight;
      g.cx = g.w / 2;
      g.cy = g.h / 2;
      g.unit = Math.min(g.w, g.h);
      g.top = safeTop();
      canvas.width = Math.round(g.w * dpr);
      canvas.height = Math.round(g.h * dpr);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const view: Attitude = { pitch: bus.t.pitch, roll: bus.t.roll, heading: bus.t.heading };
    let last = performance.now();
    let fps = 60;
    let raf = 0;

    const frame = (now: number): void => {
      const dt = Math.min(0.1, Math.max(0.0001, (now - last) / 1000));
      last = now;
      fps += (1 / dt - fps) * 0.05;
      bus.t.fps = fps;

      engine.tick(dt, g.w, g.h, now);

      // Smooth attitude toward sensor values (frame-rate independent).
      const k = smoothK(HUD.attitudeSmoothing, dt);
      view.pitch += (bus.t.pitch - view.pitch) * k;
      view.roll += angleDelta(view.roll, bus.t.roll) * k;
      view.heading = wrap360(view.heading + angleDelta(view.heading, bus.t.heading) * k);

      bus.t.lockId = findLock(g, bus.t.tracks, bus.t.frame);

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Transparent clear: the root is #000, so this is black on optical
      // displays and lets the camera <video> show through in passthrough mode.
      ctx.clearRect(0, 0, g.w, g.h);

      drawTargets(ctx, g, bus.t.tracks, bus.t.frame, bus.t.lockId, now, attitudeReadoutRects(g));
      drawHorizon(ctx, g, view);
      drawRollScale(ctx, g, view);
      drawReticle(ctx, g);
      drawCompass(ctx, g, view.heading, bus.t.headingSource);

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [engine]);

  return <canvas ref={ref} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden />;
}

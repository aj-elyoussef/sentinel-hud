import { HUD } from '../config/hud';
import { bus } from '../core/TelemetryBus';

const GEO_ERRORS: Record<number, string> = {
  1: 'GPS_DENIED',
  2: 'GPS_UNAVAILABLE',
  3: 'GPS_TIMEOUT',
};

/**
 * GNSS position + ground course. A moving GPS course (> 1 m/s) is offered to
 * the heading arbiter, so vehicles without a magnetometer still get a compass.
 */
export function startGeolocation(live: boolean): () => void {
  let simTimer = 0;
  let hadFix = false;

  const startSim = (code: string): void => {
    bus.t.gpsSource = 'SIM';
    bus.setStatus('GPS', 'SIM', `${code} // SIM_COORDS`);
    const t0 = performance.now();
    const tick = (): void => {
      const t = (performance.now() - t0) / 1000;
      bus.t.lat = HUD.simHome.lat + Math.sin(t / 80) * 0.0009;
      bus.t.lon = HUD.simHome.lon + Math.cos(t / 95) * 0.0011;
      bus.t.accuracyM = 4 + Math.round(Math.abs(Math.sin(t / 7)) * 3);
      bus.t.speedMs = 1.3 + Math.sin(t / 11) * 0.3;
    };
    tick();
    window.clearInterval(simTimer);
    simTimer = window.setInterval(tick, 1000);
  };

  if (!live) {
    startSim('DEMO_MODE');
    return () => window.clearInterval(simTimer);
  }
  if (!('geolocation' in navigator)) {
    startSim('GPS_UNSUPPORTED');
    return () => window.clearInterval(simTimer);
  }

  bus.setStatus('GPS', 'INIT', 'GPS_ACQUIRING');

  const watchId = navigator.geolocation.watchPosition(
    (pos) => {
      if (!hadFix) {
        hadFix = true;
        window.clearInterval(simTimer);
      }
      const c = pos.coords;
      bus.t.gpsSource = 'GNSS';
      bus.t.lat = c.latitude;
      bus.t.lon = c.longitude;
      bus.t.accuracyM = Math.round(c.accuracy);
      bus.t.speedMs = c.speed;
      bus.setStatus('GPS', c.accuracy > 50 ? 'SIM' : 'ONLINE', c.accuracy > 50 ? 'GNSS_WEAK // LOW_ACCURACY' : 'GNSS_FIX');
      if (c.heading != null && !Number.isNaN(c.heading) && (c.speed ?? 0) > 1) {
        bus.offerHeading(c.heading, 'GPS');
      }
    },
    (err) => {
      const code = GEO_ERRORS[err.code] ?? 'GPS_FAULT';
      if (hadFix) bus.setStatus('GPS', 'OFFLINE', `${code} // LAST_FIX`);
      else if (bus.t.gpsSource !== 'SIM') startSim(code);
    },
    { enableHighAccuracy: true, maximumAge: 1000, timeout: 15000 },
  );

  return () => {
    navigator.geolocation.clearWatch(watchId);
    window.clearInterval(simTimer);
  };
}

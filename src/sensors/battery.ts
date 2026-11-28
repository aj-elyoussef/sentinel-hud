import { bus } from '../core/TelemetryBus';
import type { BatteryManagerLike, NavigatorWithBattery } from '../types/browser-apis';

/**
 * Battery Status API (Chromium only). Safari and Firefox don't expose it, so
 * the HUD reports `BATT_API_N/A` — or a simulated drain in Demo Mode.
 */
export function startBattery(live: boolean): () => void {
  const nav = navigator as NavigatorWithBattery;
  let simTimer = 0;

  const startSim = (code: string): void => {
    let level = 87;
    bus.t.batteryPct = level;
    bus.t.charging = false;
    bus.setStatus('BATT', 'SIM', code);
    simTimer = window.setInterval(() => {
      level = level <= 12 ? 87 : level - 1;
      bus.t.batteryPct = level;
    }, 20000);
  };

  if (typeof nav.getBattery !== 'function') {
    if (live) bus.setStatus('BATT', 'OFFLINE', 'BATT_API_N/A');
    else startSim('BATT_API_N/A // SIM_CELL');
    return () => window.clearInterval(simTimer);
  }

  let mgr: BatteryManagerLike | null = null;
  let stopped = false;
  const update = (): void => {
    if (!mgr) return;
    bus.t.batteryPct = Math.round(mgr.level * 100);
    bus.t.charging = mgr.charging;
  };

  nav
    .getBattery()
    .then((b) => {
      if (stopped) return;
      mgr = b;
      update();
      b.addEventListener('levelchange', update);
      b.addEventListener('chargingchange', update);
      bus.setStatus('BATT', 'ONLINE', 'BATT_LINK');
    })
    .catch(() => {
      if (!stopped) bus.setStatus('BATT', 'OFFLINE', 'BATT_DENIED');
    });

  return () => {
    stopped = true;
    window.clearInterval(simTimer);
    mgr?.removeEventListener('levelchange', update);
    mgr?.removeEventListener('chargingchange', update);
  };
}

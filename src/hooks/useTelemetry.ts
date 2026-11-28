import { useEffect, useState, useSyncExternalStore } from 'react';
import { bus } from '../core/TelemetryBus';
import type { StatusMap, Telemetry } from '../types/telemetry';

/**
 * Low-frequency telemetry snapshot for DOM readouts. Text doesn't need 60 Hz —
 * polling at a few Hz keeps React out of the render hot path entirely.
 */
export function useTelemetrySnapshot(hz = 4): Telemetry {
  const [snap, setSnap] = useState<Telemetry>(() => bus.snapshot());
  useEffect(() => {
    const id = window.setInterval(() => setSnap(bus.snapshot()), 1000 / hz);
    return () => window.clearInterval(id);
  }, [hz]);
  return snap;
}

/** Event-driven subsystem status (changes rarely). */
export function useSubsystemStatus(): StatusMap {
  return useSyncExternalStore(bus.subscribeStatus, bus.getStatus, bus.getStatus);
}

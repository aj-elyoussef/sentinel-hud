import type { StatusMap, Telemetry } from '../types/telemetry';
import { fmtCoord, fmtHeading, rankedTargets, trackTag } from './tactical';

/**
 * Serialises the live HUD state into a compact, token-cheap block that grounds
 * every assistant answer in sensor data (and lets it say NO DATA honestly).
 */
export function buildTelemetryContext(t: Telemetry, status: StatusMap): string {
  const lines: string[] = [];
  lines.push(`UTC ${new Date().toISOString().slice(11, 19)}`);
  lines.push(
    `ATTITUDE pitch ${t.pitch.toFixed(1)}° roll ${t.roll.toFixed(1)}° heading ${fmtHeading(t.heading)} (src ${t.headingSource})`,
  );
  lines.push(
    t.lat == null
      ? 'POSITION NO FIX'
      : `POSITION ${fmtCoord(t.lat, 'N', 'S')} ${fmtCoord(t.lon, 'E', 'W')} ±${t.accuracyM ?? '?'}m speed ${
          t.speedMs != null ? t.speedMs.toFixed(1) : '?'
        }m/s (src ${t.gpsSource})`,
  );
  lines.push(
    t.batteryPct == null ? 'BATTERY NO DATA' : `BATTERY ${t.batteryPct}%${t.charging ? ' charging' : ''}`,
  );

  const targets = rankedTargets(t).slice(0, 6);
  if (!targets.length) {
    lines.push('TARGETS none');
  } else {
    lines.push(`TARGETS ${t.tracks.length} (camera feed: ${t.frame.source})`);
    for (const b of targets) {
      lines.push(
        `- ${trackTag(b.track)} ${b.track.cls} ${Math.round(b.track.score * 100)}% bearing ${fmtHeading(b.absDeg)} ` +
          `(${b.clock} o'clock) size ${b.sizePct}%${b.track.id === t.lockId ? ' LOCKED' : ''}`,
      );
    }
  }

  const degraded = Object.entries(status)
    .filter(([, s]) => s.state !== 'ONLINE')
    .map(([k, s]) => `${k}:${s.code}`);
  lines.push(`SYSTEMS ${degraded.length ? degraded.join(', ') : 'all nominal'}`);
  return lines.join('\n');
}

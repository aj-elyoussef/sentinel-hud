import type { ReactNode } from 'react';
import { HUD } from '../../config/hud';
import { useTelemetrySnapshot } from '../../hooks/useTelemetry';
import { fmtCoord } from '../../ai/tactical';
import type { HudMode } from '../../types/telemetry';

const POS = {
  tl: 'left-[calc(var(--sal)+14px)] top-[calc(var(--sat)+12px)] items-start',
  tr: 'right-[calc(var(--sar)+14px)] top-[calc(var(--sat)+12px)] items-end',
  bl: 'left-[calc(var(--sal)+14px)] bottom-[calc(var(--sab)+56px)] items-start',
  br: 'right-[calc(var(--sar)+14px)] bottom-[calc(var(--sab)+56px)] items-end',
} as const;

function Corner({ pos, children }: { pos: keyof typeof POS; children: ReactNode }) {
  return (
    <div className={`pointer-events-none absolute flex flex-col gap-0.5 text-[11px] leading-tight sm:text-xs ${POS[pos]}`}>
      {children}
    </div>
  );
}

function Row({ k, v, alert = false }: { k: string; v: string; alert?: boolean }) {
  return (
    <div className="flex gap-2 tabular-nums">
      <span className="text-hud/50">{k}</span>
      <span className={alert ? 'font-semibold text-alert' : 'text-hud'}>{v}</span>
    </div>
  );
}

const ms = (v: number | null): string => (v == null ? '----' : `${Math.round(v).toString().padStart(4, ' ')}MS`);

/** Minimal edge-anchored readouts: performance (TL), power (TR), position (BL), sources (BR). */
export function TelemetryCorners({ mode }: { mode: HudMode }) {
  const t = useTelemetrySnapshot(4);
  const low = t.batteryPct != null && t.batteryPct < HUD.lowBatteryPct && !t.charging;

  return (
    <>
      <Corner pos="tl">
        <Row k="FPS" v={Math.round(t.fps).toString().padStart(3, '0')} alert={t.fps < 30} />
        <Row k="CV " v={ms(t.cvMs)} alert={(t.cvMs ?? 0) > 120} />
        <Row k="AI " v={ms(t.aiMs)} alert={(t.aiMs ?? 0) > 2500} />
      </Corner>

      <Corner pos="tr">
        <Row
          k="BATT"
          v={t.batteryPct == null ? '--%' : `${t.batteryPct}%${t.charging ? ' CHG' : ''}`}
          alert={low}
        />
        <Row k="MODE" v={mode === 'DEMO' ? 'DEMO // SIM' : 'LIVE'} alert={mode === 'DEMO'} />
        <Row k="TGT" v={t.tracks.length.toString().padStart(2, '0')} />
      </Corner>

      <Corner pos="bl">
        <Row k="LAT" v={fmtCoord(t.lat, 'N', 'S')} alert={t.gpsSource === 'SIM'} />
        <Row k="LON" v={fmtCoord(t.lon, 'E', 'W')} alert={t.gpsSource === 'SIM'} />
        <Row
          k="ACC"
          v={`${t.accuracyM == null ? '--' : `±${t.accuracyM}M`}  SPD ${t.speedMs == null ? '--' : `${t.speedMs.toFixed(1)}M/S`}`}
        />
      </Corner>

      <Corner pos="br">
        <Row k="ATT" v={t.orientSource} alert={t.orientSource === 'SIM'} />
        <Row k="HDG" v={t.headingSource} alert={t.headingSource === 'SIM' || t.headingSource === 'REL'} />
        <Row k="UTC" v={new Date().toISOString().slice(11, 19)} />
      </Corner>
    </>
  );
}

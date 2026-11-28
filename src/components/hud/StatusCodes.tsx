import { useSubsystemStatus } from '../../hooks/useTelemetry';
import type { HudMode, Subsystem } from '../../types/telemetry';

const ORDER: Subsystem[] = ['ORIENT', 'COMPASS', 'GPS', 'BATT', 'CAM', 'CV', 'AI', 'VOICE'];

/**
 * Left-edge fault annunciator. Only non-nominal subsystems are listed, so a
 * fully healthy HUD shows nothing here. Unexpected degradation is amber;
 * simulation that the operator *chose* (Demo Mode) stays dim cyan.
 */
export function StatusCodes({ mode }: { mode: HudMode }) {
  const status = useSubsystemStatus();
  const items = ORDER.filter((k) => status[k].state !== 'ONLINE');
  if (!items.length) return null;

  return (
    <ul
      className="pointer-events-none absolute left-[calc(var(--sal)+14px)] top-[26%] flex flex-col gap-1 text-[10px] leading-none sm:text-[11px]"
      aria-label="Subsystem status"
    >
      {items.map((k) => {
        const s = status[k];
        const tone =
          s.state === 'INIT'
            ? 'text-hud/60 animate-pulse'
            : s.state === 'SIM' && mode === 'DEMO'
              ? 'text-hud/55'
              : 'text-alert';
        return (
          <li key={k} className={`flex gap-2 ${tone}`}>
            <span className="w-14 opacity-70">{k}</span>
            {/* Narrow portrait screens get the state only; the full code from `sm` up. */}
            <span className="sm:hidden">{s.state}</span>
            <span className="hidden sm:inline">{s.code}</span>
          </li>
        );
      })}
    </ul>
  );
}

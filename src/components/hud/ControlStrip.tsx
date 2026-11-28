import type { ReactNode } from 'react';
import type { HudMode } from '../../types/telemetry';

export interface HudToggles {
  passthrough: boolean;
  mirror: boolean;
  tts: boolean;
  wake: boolean;
}

interface Props {
  mode: HudMode;
  toggles: HudToggles;
  voiceSupported: boolean;
  pttActive: boolean;
  onPttDown: () => void;
  onPttUp: () => void;
  onCmd: () => void;
  onMode: () => void;
  onToggle: (k: keyof HudToggles) => void;
  onHelp: () => void;
}

function Btn({
  hotkey,
  on,
  onClick,
  children,
  disabled,
}: {
  hotkey: string;
  on?: boolean;
  onClick?: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`px-1 py-1 tracking-widest transition-colors disabled:opacity-30 ${on ? 'text-hud' : 'text-hud/45 hover:text-hud/80'}`}
    >
      <span className="hidden text-hud/35 sm:inline">[{hotkey}] </span>
      {children}
    </button>
  );
}

/**
 * Bottom-edge control legend that doubles as touch controls. It sits at low
 * opacity until hovered or touched, so it never competes with telemetry.
 */
export function ControlStrip(p: Props) {
  const t = p.toggles;
  return (
    <nav
      className="absolute inset-x-0 bottom-[calc(var(--sab)+8px)] flex flex-wrap items-center justify-center gap-x-2 text-[10px] opacity-60 transition-opacity hover:opacity-100 focus-within:opacity-100 sm:text-[11px]"
      aria-label="HUD controls"
    >
      <button
        type="button"
        disabled={!p.voiceSupported}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          p.onPttDown();
        }}
        onPointerUp={p.onPttUp}
        onPointerCancel={p.onPttUp}
        onContextMenu={(e) => e.preventDefault()}
        className={`touch-none select-none border px-2 py-1 tracking-widest disabled:opacity-30 ${
          p.pttActive ? 'border-alert text-alert' : 'border-hud/40 text-hud/80'
        }`}
      >
        <span className="hidden sm:inline">[SPC] </span>HOLD MIC
      </button>
      <Btn hotkey="/" onClick={p.onCmd} on>
        CMD
      </Btn>
      <Btn hotkey="D" onClick={p.onMode} on={p.mode === 'DEMO'}>
        {p.mode === 'DEMO' ? 'DEMO' : 'LIVE'}
      </Btn>
      <Btn hotkey="V" onClick={() => p.onToggle('passthrough')} on={t.passthrough}>
        FEED:{t.passthrough ? 'CAM' : 'OPTIC'}
      </Btn>
      <Btn hotkey="M" onClick={() => p.onToggle('mirror')} on={t.mirror}>
        MIRROR
      </Btn>
      <Btn hotkey="S" onClick={() => p.onToggle('tts')} on={t.tts}>
        VOX
      </Btn>
      <Btn hotkey="K" onClick={() => p.onToggle('wake')} on={t.wake} disabled={!p.voiceSupported}>
        WAKE
      </Btn>
      <Btn hotkey="H" onClick={p.onHelp}>
        HELP
      </Btn>
    </nav>
  );
}

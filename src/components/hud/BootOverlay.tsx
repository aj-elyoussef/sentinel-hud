import { ENV, aiConfigured } from '../../config/env';
import type { HudMode } from '../../types/telemetry';

interface Props {
  onEngage: (mode: HudMode) => void;
}

/**
 * Boot screen. Its real job is to collect the user gesture that iOS / Chrome
 * require before motion sensors, camera, microphone and audio can start.
 */
export function BootOverlay({ onEngage }: Props) {
  const ai = ENV.proxyUrl
    ? 'PROXY LINK'
    : aiConfigured()
      ? `DIRECT // ${ENV.model.toUpperCase()}`
      : 'NO KEY → OFFLINE RESPONDER';
  const secure = window.isSecureContext;

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black p-6">
      <div className="w-full max-w-md border border-hud/30 p-6 text-center">
        <div className="text-[10px] tracking-[0.4em] text-hud/50">AI TACTICAL HUD // v1.0</div>
        <h1 className="mt-2 text-3xl font-bold tracking-[0.35em] text-hud">SENTINEL</h1>

        <dl className="mx-auto mt-6 grid max-w-xs grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-left text-[11px]">
          <dt className="text-hud/50">AI LINK</dt>
          <dd className={aiConfigured() ? 'text-hud' : 'text-alert'}>{ai}</dd>
          <dt className="text-hud/50">CONTEXT</dt>
          <dd className={secure ? 'text-hud' : 'text-alert'}>{secure ? 'SECURE' : 'INSECURE // SENSORS BLOCKED'}</dd>
          <dt className="text-hud/50">CV MODEL</dt>
          <dd className="text-hud">COCO-SSD LITE // ON-DEVICE</dd>
        </dl>

        <div className="mt-8 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => onEngage('LIVE')}
            className="border border-hud py-3 text-sm font-semibold tracking-[0.3em] text-hud hover:bg-hud/10"
            autoFocus={!ENV.defaultDemo}
          >
            [ ENGAGE LIVE SENSORS ]
          </button>
          <button
            type="button"
            onClick={() => onEngage('DEMO')}
            className="border border-alert/70 py-3 text-sm font-semibold tracking-[0.3em] text-alert hover:bg-alert/10"
            autoFocus={ENV.defaultDemo}
          >
            [ DEMO // OFFLINE MODE ]
          </button>
        </div>

        <p className="mt-6 text-[10px] leading-relaxed tracking-wider text-hud/45">
          LIVE requests camera, motion, location and microphone. Every denied or missing sensor falls back to simulation
          with an on-screen status code. DEMO needs no permissions, webcam or API key.
        </p>
      </div>
    </div>
  );
}

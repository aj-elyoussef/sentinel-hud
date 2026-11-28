import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AssistantReadout } from './components/hud/AssistantReadout';
import { BootOverlay } from './components/hud/BootOverlay';
import { ControlStrip, type HudToggles } from './components/hud/ControlStrip';
import { HelpOverlay } from './components/hud/HelpOverlay';
import { HudCanvas } from './components/hud/HudCanvas';
import { StatusCodes } from './components/hud/StatusCodes';
import { TelemetryCorners } from './components/hud/TelemetryCorners';
import { HudEngine } from './core/HudEngine';
import { useAssistant } from './hooks/useAssistant';
import type { HudMode } from './types/telemetry';

const isTyping = (e: KeyboardEvent): boolean => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

const toggleFullscreen = (): void => {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen?.().catch(() => undefined);
};

/**
 * Composition root.
 *
 * URL flags (handy for kiosks, glasses and the GitHub Pages demo):
 *   ?autostart=demo   skip the boot screen straight into Demo Mode
 *   ?mirror=1         start mirrored (windshield reflection)
 *   ?feed=cam         start with camera passthrough visible
 */
export default function App() {
  const params = useMemo(() => new URLSearchParams(window.location.search), []);
  const engine = useMemo(() => new HudEngine(), []);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [booted, setBooted] = useState(false);
  const [mode, setMode] = useState<HudMode>('DEMO');
  const [help, setHelp] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [toggles, setToggles] = useState<HudToggles>({
    passthrough: params.get('feed') === 'cam',
    mirror: params.get('mirror') === '1',
    tts: false,
    wake: false,
  });

  const ai = useAssistant(mode, toggles.tts, toggles.wake);

  useEffect(() => {
    engine.attachVideo(videoRef.current);
    return () => engine.stop();
  }, [engine]);

  // Called directly from click / key handlers so the user gesture reaches the
  // permission prompts.
  const engage = useCallback(
    (m: HudMode) => {
      setMode(m);
      setBooted(true);
      void engine.start(m);
    },
    [engine],
  );

  useEffect(() => {
    if (params.get('autostart') === 'demo') engage('DEMO');
  }, [params, engage]);

  const toggle = useCallback((k: keyof HudToggles) => setToggles((t) => ({ ...t, [k]: !t[k] })), []);

  // Keyboard map — read latest values through a ref to keep one listener.
  const live = useRef({ mode, booted, help, cmdOpen, ai, engage, toggle });
  live.current = { mode, booted, help, cmdOpen, ai, engage, toggle };

  useEffect(() => {
    const down = (e: KeyboardEvent): void => {
      const s = live.current;
      if (!s.booted || isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.code) {
        case 'Space':
          e.preventDefault();
          if (!e.repeat) s.ai.pttDown();
          break;
        case 'Slash':
        case 'Enter':
          e.preventDefault();
          setCmdOpen(true);
          break;
        case 'KeyD':
          s.engage(s.mode === 'DEMO' ? 'LIVE' : 'DEMO');
          break;
        case 'KeyV':
          s.toggle('passthrough');
          break;
        case 'KeyM':
          s.toggle('mirror');
          break;
        case 'KeyS':
          s.toggle('tts');
          break;
        case 'KeyK':
          s.toggle('wake');
          break;
        case 'KeyF':
          toggleFullscreen();
          break;
        case 'KeyH':
          setHelp((h) => !h);
          break;
        case 'Escape':
          setHelp(false);
          setCmdOpen(false);
          break;
      }
    };
    const up = (e: KeyboardEvent): void => {
      if (e.code === 'Space' && !isTyping(e)) live.current.ai.pttUp();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  return (
    <main
      className={`relative h-dvh w-screen select-none overflow-hidden bg-black font-mono text-hud ${
        toggles.mirror ? '-scale-x-100' : ''
      }`}
    >
      {/* Camera feed: always decoding for CV; only *visible* in passthrough mode. */}
      <video
        ref={videoRef}
        className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
          toggles.passthrough ? 'opacity-70' : 'opacity-0'
        }`}
        muted
        playsInline
        aria-hidden
      />

      <HudCanvas engine={engine} />

      {booted && (
        <>
          <TelemetryCorners mode={mode} />
          <StatusCodes mode={mode} />
          <AssistantReadout
            reply={ai.reply}
            pending={ai.pending}
            voiceState={ai.voiceState}
            partial={ai.partial}
            cmdOpen={cmdOpen}
            onSubmit={ai.submit}
            onCloseCmd={() => setCmdOpen(false)}
          />
          <ControlStrip
            mode={mode}
            toggles={toggles}
            voiceSupported={ai.voiceSupported}
            pttActive={ai.voiceState === 'PTT'}
            onPttDown={ai.pttDown}
            onPttUp={ai.pttUp}
            onCmd={() => setCmdOpen(true)}
            onMode={() => engage(mode === 'DEMO' ? 'LIVE' : 'DEMO')}
            onToggle={toggle}
            onHelp={() => setHelp((h) => !h)}
          />
        </>
      )}

      {help && <HelpOverlay onClose={() => setHelp(false)} />}
      {!booted && <BootOverlay onEngage={engage} />}
    </main>
  );
}

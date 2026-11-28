import { HUD } from '../../config/hud';

const KEYS: Array<[string, string]> = [
  ['SPACE (hold)', 'Push-to-talk'],
  ['/  or  ENTER', 'Type a command'],
  ['K', `Wake word "${HUD.wakeWord.toUpperCase()}" on/off`],
  ['S', 'Spoken readback (VOX)'],
  ['D', 'Toggle LIVE / DEMO'],
  ['V', 'Camera passthrough vs optical (black)'],
  ['M', 'Mirror for windshield reflection'],
  ['MOUSE', 'Sim pitch (Y) / roll (X)'],
  ['ARROWS', 'Sim pitch / roll trim'],
  ['Q / E', 'Sim yaw left / right'],
  ['R', 'Reset sim attitude'],
  ['F', 'Fullscreen'],
  ['H / ESC', 'Close help'],
];

export function HelpOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/80 p-6" onClick={onClose}>
      <div className="w-full max-w-sm border border-hud/40 bg-black p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 text-[10px] tracking-[0.4em] text-hud/60">CONTROLS</div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-xs">
          {KEYS.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-hud">{k}</dt>
              <dd className="text-hud/60">{v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-4 text-[10px] tracking-wider text-hud/45">
          TRY: “{HUD.wakeWord.toUpperCase()}, WHAT'S AHEAD” // “HEADING” // “STATUS” // “WHERE AM I”
        </div>
      </div>
    </div>
  );
}

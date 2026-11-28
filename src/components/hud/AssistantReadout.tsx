import { useEffect, useRef, useState } from 'react';
import { HUD } from '../../config/hud';
import type { AssistantReply } from '../../ai/assistant';
import type { VoiceState } from '../../voice/voiceCommand';

interface Props {
  reply: AssistantReply | null;
  pending: boolean;
  voiceState: VoiceState;
  partial: string;
  cmdOpen: boolean;
  onSubmit: (q: string) => void;
  onCloseCmd: () => void;
}

/**
 * One-line assistant readout above the bottom edge. It appears only while
 * listening, processing, typing, or for HUD.readoutHoldMs after a reply, and
 * otherwise leaves the field of view completely clear.
 */
export function AssistantReadout({ reply, pending, voiceState, partial, cmdOpen, onSubmit, onCloseCmd }: Props) {
  const [fresh, setFresh] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!reply) return;
    setFresh(true);
    const id = window.setTimeout(() => setFresh(false), HUD.readoutHoldMs);
    return () => window.clearTimeout(id);
  }, [reply]);

  useEffect(() => {
    if (cmdOpen) inputRef.current?.focus();
    else setDraft('');
  }, [cmdOpen]);

  const listening = voiceState === 'PTT' || voiceState === 'WAKE_ARMED';
  const visible = fresh || pending || listening || cmdOpen;

  return (
    <div
      className={`absolute bottom-[calc(var(--sab)+120px)] left-1/2 w-[min(92vw,760px)] -translate-x-1/2 text-center transition-opacity duration-500 ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      aria-live="polite"
    >
      {listening ? (
        <div className="mb-1 text-[11px] tracking-[0.2em] text-alert">
          <span className="animate-pulse">●</span> {voiceState === 'PTT' ? 'LISTENING' : 'WAKE // AWAITING COMMAND'}
        </div>
      ) : pending ? (
        <div className="mb-1 text-[11px] tracking-[0.2em] text-hud/70">
          PROCESSING <span className="animate-pulse">▮▮▮</span>
        </div>
      ) : reply ? (
        <div className={`mb-1 text-[11px] tracking-[0.2em] ${reply.degraded ? 'text-alert' : 'text-hud/55'}`}>
          SENTINEL // {reply.source}
          {reply.degraded ? ' // FALLBACK' : ''} // {Math.round(reply.latencyMs)}MS
        </div>
      ) : null}

      {(listening || pending) && partial ? (
        <div className="truncate text-sm text-hud/60">“{partial.toUpperCase()}”</div>
      ) : reply && !cmdOpen ? (
        <div className="text-base font-semibold leading-snug tracking-wide text-hud sm:text-xl">{reply.text}</div>
      ) : null}

      {cmdOpen && (
        <form
          className="mx-auto mt-2 flex w-full max-w-xl items-center gap-2 border-b border-hud/50 pb-1"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit(draft);
            onCloseCmd();
          }}
        >
          <span className="text-hud">&gt;</span>
          <input
            ref={inputRef}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && onCloseCmd()}
            onBlur={() => !draft && onCloseCmd()}
            className="flex-1 bg-transparent uppercase text-hud caret-alert outline-none placeholder:text-hud/30"
            placeholder="QUERY // e.g. WHAT'S AHEAD"
            maxLength={160}
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="send"
          />
        </form>
      )}
    </div>
  );
}

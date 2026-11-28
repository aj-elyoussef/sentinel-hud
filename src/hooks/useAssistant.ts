import { useCallback, useEffect, useRef, useState } from 'react';
import { askAssistant, type AssistantReply } from '../ai/assistant';
import type { HudMode } from '../types/telemetry';
import { speak } from '../voice/speech';
import { VoiceCommander, type VoiceState } from '../voice/voiceCommand';

export interface AssistantApi {
  reply: AssistantReply | null;
  pending: boolean;
  voiceState: VoiceState;
  partial: string;
  voiceSupported: boolean;
  submit: (query: string) => void;
  pttDown: () => void;
  pttUp: () => void;
}

/**
 * Glue between voice/text input, the assistant router and the HUD readout.
 * Mode / TTS / wake are read through refs so voice callbacks never go stale.
 */
export function useAssistant(mode: HudMode, tts: boolean, wake: boolean): AssistantApi {
  const [reply, setReply] = useState<AssistantReply | null>(null);
  const [pending, setPending] = useState(false);
  const [voiceState, setVoiceState] = useState<VoiceState>('IDLE');
  const [partial, setPartial] = useState('');
  const [voiceSupported, setVoiceSupported] = useState(false);

  const modeRef = useRef(mode);
  const ttsRef = useRef(tts);
  modeRef.current = mode;
  ttsRef.current = tts;

  const reqId = useRef(0);
  const voiceRef = useRef<VoiceCommander | null>(null);

  const submit = useCallback((raw: string) => {
    const query = raw.trim();
    if (!query) return;
    const id = ++reqId.current;
    setPending(true);
    setPartial(query);
    void askAssistant(query, modeRef.current).then((r) => {
      if (id !== reqId.current) return; // superseded by a newer query
      setReply(r);
      setPending(false);
      setPartial('');
      if (ttsRef.current) speak(r.text);
    });
  }, []);

  useEffect(() => {
    const v = new VoiceCommander({
      onCommand: submit,
      onPartial: setPartial,
      onState: setVoiceState,
    });
    voiceRef.current = v;
    setVoiceSupported(v.supported);
    return () => {
      v.dispose();
      voiceRef.current = null;
    };
  }, [submit]);

  useEffect(() => {
    voiceRef.current?.setWake(wake);
  }, [wake]);

  const pttDown = useCallback(() => voiceRef.current?.startPTT(), []);
  const pttUp = useCallback(() => voiceRef.current?.stopPTT(), []);

  return { reply, pending, voiceState, partial, voiceSupported, submit, pttDown, pttUp };
}

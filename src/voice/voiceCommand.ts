import { HUD } from '../config/hud';
import { bus } from '../core/TelemetryBus';
import {
  getSpeechRecognitionCtor,
  type SpeechRecognitionLike,
  type SpeechResultEventLike,
} from '../types/browser-apis';

export type VoiceState = 'IDLE' | 'PTT' | 'WAKE_LISTEN' | 'WAKE_ARMED';

export interface VoiceHandlers {
  onCommand: (text: string) => void;
  onPartial: (text: string) => void;
  onState: (state: VoiceState) => void;
}

const SPEECH_ERRORS: Record<string, string> = {
  'not-allowed': 'MIC_DENIED',
  'service-not-allowed': 'MIC_DENIED',
  'audio-capture': 'MIC_NOT_FOUND',
  network: 'VOICE_NET_FAIL',
  'language-not-supported': 'VOICE_LANG_UNSUPPORTED',
};

/**
 * Hands-free command input over the Web Speech API.
 *
 *  - Push-to-talk: hold SPACE (or the on-screen MIC button) and speak.
 *  - Wake word:    continuous listening; say "SENTINEL, what's ahead?" or say
 *                  "SENTINEL" and then the command within HUD.wakeArmMs.
 *
 * Each session uses a fresh recognizer instance — far more reliable across
 * Chrome/Edge/Safari than restarting one instance in different modes.
 */
export class VoiceCommander {
  readonly supported: boolean;
  private rec: SpeechRecognitionLike | null = null;
  private wakeEnabled = false;
  private armedUntil = 0;
  private pttActive = false;
  private disposed = false;
  private restartTimer = 0;

  constructor(private readonly h: VoiceHandlers) {
    this.supported = getSpeechRecognitionCtor() !== null;
    if (!this.supported) bus.setStatus('VOICE', 'OFFLINE', 'MIC_UNSUPPORTED // TEXT_ONLY');
    else bus.setStatus('VOICE', 'ONLINE', 'VOICE_PTT_READY');
  }

  // ── Push-to-talk ──────────────────────────────────────────────────────────
  startPTT(): void {
    if (!this.supported || this.pttActive || this.disposed) return;
    this.pttActive = true;
    this.kill();
    this.h.onPartial('');
    this.h.onState('PTT');

    let finalText = '';
    const rec = this.create(false);
    rec.onresult = (e) => {
      const { final, interim } = collect(e);
      finalText += final;
      this.h.onPartial((finalText + interim).trim());
    };
    rec.onend = () => {
      if (this.rec !== rec) return;
      this.rec = null;
      this.pttActive = false;
      const cmd = finalText.trim();
      if (cmd) this.h.onCommand(cmd);
      this.resumeWake();
    };
    this.begin(rec);
  }

  stopPTT(): void {
    if (this.pttActive) this.rec?.stop(); // final result is delivered before onend
  }

  // ── Wake word ─────────────────────────────────────────────────────────────
  setWake(enabled: boolean): void {
    if (!this.supported) return;
    this.wakeEnabled = enabled;
    if (enabled) {
      if (!this.pttActive) this.listenForWake();
    } else if (!this.pttActive) {
      this.kill();
      this.h.onState('IDLE');
      bus.setStatus('VOICE', 'ONLINE', 'VOICE_PTT_READY');
    }
  }

  dispose(): void {
    this.disposed = true;
    this.wakeEnabled = false;
    window.clearTimeout(this.restartTimer);
    this.kill();
  }

  private listenForWake(): void {
    if (this.disposed || !this.wakeEnabled) return;
    this.kill();
    const wake = HUD.wakeWord.toLowerCase();
    bus.setStatus('VOICE', 'ONLINE', `WAKE_ARMED // "${wake.toUpperCase()}"`);
    this.h.onState('WAKE_LISTEN');

    const rec = this.create(true);
    rec.onresult = (e) => {
      const { final, interim } = collect(e);
      const now = performance.now();
      if (interim && now < this.armedUntil) this.h.onPartial(interim.trim());
      if (!final) return;

      const text = final.toLowerCase().trim();
      const idx = text.indexOf(wake);
      if (idx >= 0) {
        const cmd = text.slice(idx + wake.length).replace(/^[\s,.!?]+/, '').trim();
        if (cmd) {
          this.armedUntil = 0;
          this.h.onState('WAKE_LISTEN');
          this.h.onCommand(cmd);
        } else {
          this.armedUntil = now + HUD.wakeArmMs;
          this.h.onPartial('');
          this.h.onState('WAKE_ARMED');
        }
      } else if (now < this.armedUntil) {
        this.armedUntil = 0;
        this.h.onState('WAKE_LISTEN');
        this.h.onCommand(text);
      }
    };
    rec.onend = () => {
      if (this.rec !== rec) return;
      this.rec = null;
      // Browsers end continuous sessions after silence; quietly re-arm.
      this.restartTimer = window.setTimeout(() => this.listenForWake(), 250);
    };
    this.begin(rec);
  }

  private resumeWake(): void {
    if (this.wakeEnabled) this.listenForWake();
    else this.h.onState('IDLE');
  }

  private create(continuous: boolean): SpeechRecognitionLike {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) throw new Error('unreachable: speech unsupported');
    const rec = new Ctor();
    rec.continuous = continuous;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = navigator.language || 'en-US';
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      const code = SPEECH_ERRORS[e.error] ?? 'VOICE_FAULT';
      bus.setStatus('VOICE', 'OFFLINE', `${code} // TEXT_ONLY`);
      if (code === 'MIC_DENIED') this.wakeEnabled = false;
    };
    return rec;
  }

  private begin(rec: SpeechRecognitionLike): void {
    this.rec = rec;
    try {
      rec.start();
    } catch {
      this.rec = null;
      this.pttActive = false;
      bus.setStatus('VOICE', 'OFFLINE', 'VOICE_START_FAIL // TEXT_ONLY');
      this.h.onState('IDLE');
    }
  }

  private kill(): void {
    window.clearTimeout(this.restartTimer);
    const r = this.rec;
    this.rec = null;
    if (r) {
      r.onend = null;
      r.onresult = null;
      try {
        r.abort();
      } catch {
        /* already stopped */
      }
    }
  }
}

function collect(e: SpeechResultEventLike): { final: string; interim: string } {
  let final = '';
  let interim = '';
  for (let i = e.resultIndex; i < e.results.length; i++) {
    const r = e.results[i];
    if (r.isFinal) final += `${r[0].transcript} `;
    else interim += r[0].transcript;
  }
  return { final, interim };
}

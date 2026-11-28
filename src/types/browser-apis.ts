/**
 * Local types for browser APIs that TypeScript's lib.dom does not ship
 * (Battery Status, Web Speech recognition, iOS compass / permission extensions).
 *
 * They are deliberately *not* global augmentations: if a future lib.dom adds
 * these APIs, nothing here can collide with it. Call sites cast through the
 * helpers below.
 */

export interface BatteryManagerLike extends EventTarget {
  readonly charging: boolean;
  /** 0..1 */
  readonly level: number;
}

export type NavigatorWithBattery = Navigator & {
  getBattery?: () => Promise<BatteryManagerLike>;
};

/** iOS Safari: true-north heading + permission gate for motion sensors. */
export type CompassOrientationEvent = DeviceOrientationEvent & {
  webkitCompassHeading?: number;
};

export interface PermissionGated {
  requestPermission?: () => Promise<'granted' | 'denied' | 'default'>;
}

export interface SpeechAlternativeLike {
  readonly transcript: string;
}

export interface SpeechResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechAlternativeLike;
}

export interface SpeechResultEventLike extends Event {
  readonly resultIndex: number;
  readonly results: { readonly length: number; [index: number]: SpeechResultLike };
}

export interface SpeechErrorEventLike extends Event {
  readonly error: string;
}

export interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((ev: SpeechResultEventLike) => void) | null;
  onerror: ((ev: SpeechErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechCtor = new () => SpeechRecognitionLike;

export const getSpeechRecognitionCtor = (): SpeechCtor | null => {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

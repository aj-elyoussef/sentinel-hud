/** Optional spoken readback of assistant replies (Speech Synthesis API). */
export function speak(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(
    // Read "//" separators as pauses and "°" as degrees.
    text.replace(/\s*\/\/\s*/g, '. ').replace(/°/g, ' degrees').toLowerCase(),
  );
  u.rate = 1.12;
  u.pitch = 0.9;
  window.speechSynthesis.speak(u);
}

export const speechSynthesisSupported = (): boolean =>
  typeof window !== 'undefined' && 'speechSynthesis' in window;

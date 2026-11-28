import { HUD } from '../config/hud';

/**
 * Hard brevity guarantee for HUD readouts: first line only, markdown stripped,
 * uppercase, and truncated to HUD.aiMaxWords words.
 */
export function enforceBrevity(raw: string, maxWords: number = HUD.aiMaxWords): string {
  const firstLine = raw.split(/\r?\n/).find((l) => l.trim()) ?? '';
  const words = firstLine
    .replace(/[*_#`>~[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  return words.slice(0, maxWords).join(' ').replace(/[.,;:]+$/, '').toUpperCase();
}

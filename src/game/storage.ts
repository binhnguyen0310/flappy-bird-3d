import { MEDAL_THRESHOLDS, STORAGE_KEYS } from './config';
import type { MedalTier } from './types';

export function loadHighScore(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.highScore);
    if (!raw) return 0;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.highScore, String(Math.max(0, Math.floor(score))));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function loadMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEYS.muted) === '1';
  } catch {
    return false;
  }
}

export function saveMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(STORAGE_KEYS.muted, muted ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}

export function getMedalTier(score: number): MedalTier {
  if (score >= MEDAL_THRESHOLDS.diamond) return 'diamond';
  if (score >= MEDAL_THRESHOLDS.gold) return 'gold';
  if (score >= MEDAL_THRESHOLDS.silver) return 'silver';
  if (score >= MEDAL_THRESHOLDS.bronze) return 'bronze';
  return 'none';
}

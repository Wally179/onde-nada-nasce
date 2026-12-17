import { Injectable, signal } from '@angular/core';

const AMBIENCE_VOLUME_KEY = 'ambienceVolume';
const DEFAULT_AMBIENCE_VOLUME = 0.7;

const readNumber = (key: string, fallback: number): number => {
  if (typeof localStorage === 'undefined') return fallback;
  const raw = localStorage.getItem(key);
  const value = raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? value : fallback;
};

/** Preferências do jogador guardadas no navegador. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  /** Volume do som ambiente e da música das cenas, de 0 a 1. */
  readonly ambienceVolume = signal(readNumber(AMBIENCE_VOLUME_KEY, DEFAULT_AMBIENCE_VOLUME));

  setAmbienceVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, volume));
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(AMBIENCE_VOLUME_KEY, String(clamped));
    }
    this.ambienceVolume.set(clamped);
  }
}

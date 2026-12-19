import { Injectable, signal } from '@angular/core';

/** Chave antiga: guardava um volume só para música e efeitos. Vira o volume da música. */
const MUSIC_VOLUME_KEY = 'ambienceVolume';
const SFX_VOLUME_KEY = 'sfxVolume';
const DEFAULT_MUSIC_VOLUME = 0.7;
const DEFAULT_SFX_VOLUME = 0.8;

const readNumber = (key: string, fallback: number): number => {
  if (typeof localStorage === 'undefined') return fallback;
  const raw = localStorage.getItem(key);
  const value = raw === null ? NaN : Number(raw);
  return Number.isFinite(value) ? value : fallback;
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

const store = (key: string, value: number) => {
  if (typeof localStorage !== 'undefined') localStorage.setItem(key, String(value));
};

/** Preferências do jogador guardadas no navegador. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  /** Volume da música e do som ambiente das cenas, de 0 a 1. */
  readonly musicVolume = signal(readNumber(MUSIC_VOLUME_KEY, DEFAULT_MUSIC_VOLUME));
  /** Volume dos efeitos curtos (teclas, cliques, mochila, orelhão...), de 0 a 1. */
  readonly sfxVolume = signal(readNumber(SFX_VOLUME_KEY, DEFAULT_SFX_VOLUME));

  setMusicVolume(volume: number): void {
    const v = clamp01(volume);
    store(MUSIC_VOLUME_KEY, v);
    this.musicVolume.set(v);
  }

  setSfxVolume(volume: number): void {
    const v = clamp01(volume);
    store(SFX_VOLUME_KEY, v);
    this.sfxVolume.set(v);
  }
}

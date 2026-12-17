import { create } from 'zustand';

const read = (key: string, fallback: number) => {
  if (typeof window === 'undefined') return fallback;
  const v = localStorage.getItem(key);
  const n = v === null ? NaN : Number(v);
  return Number.isFinite(n) ? n : fallback;
};

interface SettingsState {
  /** Volume do som ambiente e da música das cenas, de 0 a 1. */
  ambienceVolume: number;
  setAmbienceVolume: (v: number) => void;
}

export const useSettingsStore = create<SettingsState>((set) => ({
  ambienceVolume: read('ambienceVolume', 0.7),
  setAmbienceVolume: (v) => {
    const clamped = Math.min(1, Math.max(0, v));
    if (typeof window !== 'undefined') localStorage.setItem('ambienceVolume', String(clamped));
    set({ ambienceVolume: clamped });
  },
}));

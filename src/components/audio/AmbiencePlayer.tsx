'use client';

import { useEffect, useRef } from 'react';
import { useSettingsStore } from '../../store/settingsStore';

const FADE_MS = 1500;

interface AmbiencePlayerProps {
  /** Arquivo em /assets/audio/ambience/ (ex.: "sala.ogg"). Sem valor, o som some aos poucos. */
  src?: string;
}

/**
 * Toca o som ambiente da cena em loop e faz uma transição suave (crossfade) quando a cena muda.
 * O navegador só deixa tocar som depois de um clique/tecla: se o play for recusado, tenta de novo
 * na primeira interação do jogador.
 */
export default function AmbiencePlayer({ src }: AmbiencePlayerProps) {
  const volume = useSettingsStore((s) => s.ambienceVolume);
  const currentRef = useRef<HTMLAudioElement | null>(null);
  const volumeRef = useRef(volume);

  useEffect(() => {
    volumeRef.current = volume;
    if (currentRef.current) currentRef.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    const prev = currentRef.current;
    let next: HTMLAudioElement | null = null;
    if (src) {
      next = new Audio(`/assets/audio/ambience/${src}`);
      next.loop = true;
      next.volume = 0;
    }
    currentRef.current = next;

    let raf = 0;
    let cancelled = false;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / FADE_MS);
      if (next) next.volume = volumeRef.current * k;
      if (prev) prev.volume = Math.max(0, prev.volume * (1 - k));
      if (k < 1) raf = requestAnimationFrame(step);
      else if (prev) { prev.pause(); prev.src = ''; }
    };

    const retry = () => {
      next?.play().catch(() => {});
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
    };
    if (next) {
      next.play().catch((err: DOMException) => {
        // só espera um clique quando o navegador bloqueou o autoplay
        if (cancelled || err.name !== 'NotAllowedError') return;
        window.addEventListener('pointerdown', retry, { once: true });
        window.addEventListener('keydown', retry, { once: true });
      });
    }
    raf = requestAnimationFrame(step);

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
      if (prev && prev !== currentRef.current) { prev.pause(); prev.src = ''; }
    };
  }, [src]);

  // Para tudo ao sair do jogo
  useEffect(() => () => {
    currentRef.current?.pause();
    if (currentRef.current) currentRef.current.src = '';
  }, []);

  return null;
}

import { Injectable, inject } from '@angular/core';
import { SettingsService } from './settings.service';

/** Efeitos curtos gerados por tools/pixelart/audio/efeitos.py */
export type SfxName =
  | 'carta-abrir' | 'papel' | 'tecla' | 'transicao' | 'clique'
  | 'ficha' | 'ziper' | 'item' | 'sanidade' | 'dano' | 'respiracao'
  | 'sussurro-esq' | 'sussurro-dir';

const SFX_DIR = '/assets/audio/sfx/';

/**
 * Toca efeitos sonoros curtos (one-shot) no volume de efeitos.
 * Cada efeito fica carregado uma vez e é clonado a cada toque, para poder sobrepor (ex.: teclas).
 */
@Injectable({ providedIn: 'root' })
export class SfxService {
  private readonly settings = inject(SettingsService);
  private readonly cache = new Map<SfxName, HTMLAudioElement>();

  play(name: SfxName, volume = 1): void {
    if (typeof Audio === 'undefined') return;
    let base = this.cache.get(name);
    if (!base) {
      base = new Audio(SFX_DIR + name + '.ogg');
      base.preload = 'auto';
      this.cache.set(name, base);
    }
    const a = base.cloneNode(true) as HTMLAudioElement;
    a.volume = Math.min(1, Math.max(0, this.settings.sfxVolume() * volume));
    a.play().catch(() => {}); // antes do primeiro clique o navegador pode recusar; tudo bem
  }
}

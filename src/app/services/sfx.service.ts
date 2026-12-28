import { Injectable, inject } from '@angular/core';
import { SettingsService } from './settings.service';

/** Efeitos curtos gerados por tools/pixelart/audio/efeitos.py e minigames.py */
export type SfxName =
  | 'carta-abrir' | 'papel' | 'tecla' | 'transicao' | 'clique'
  | 'ficha' | 'ziper' | 'item' | 'sanidade' | 'dano' | 'respiracao'
  | 'sussurro-esq' | 'sussurro-dir'
  | 'riso-prende' | 'riso-muro' | 'riso-mecanica' | 'riso-voce'
  | 'dado-arremesso' | 'dado-mesa-1' | 'dado-mesa-2' | 'dado-mesa-3' | 'dado-parede'
  | 'braco-baque' | 'braco-toque' | 'braco-range' | 'braco-forca-1' | 'braco-forca-2' | 'braco-tique' | 'muro-risada'
  | 'carta-mesa-1' | 'carta-mesa-2' | 'carta-mesa-3' | 'carta-desliza' | 'baralho' | 'feijao' | 'cavaco-vitoria' | 'cavaco-derrota'
  | 'radio-dial' | 'radio-pega'
  | 'casa-rangido'
  | 'dado-sucesso' | 'dado-vinte' | 'dado-preco' | 'dado-falha' | 'dado-apagado';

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
    const a = this.load(name).cloneNode(true) as HTMLAudioElement;
    a.volume = Math.min(1, Math.max(0, this.settings.sfxVolume() * volume));
    a.play().catch(() => {}); // antes do primeiro clique o navegador pode recusar; tudo bem
  }

  /** Carrega antes de precisar: a batida do dado não pode chegar atrasada em relação à imagem. */
  preload(names: SfxName[]): void {
    if (typeof Audio === 'undefined') return;
    names.forEach(name => this.load(name).load());
  }

  private load(name: SfxName): HTMLAudioElement {
    const cached = this.cache.get(name);
    if (cached) return cached;
    const audio = new Audio(SFX_DIR + name + '.ogg');
    audio.preload = 'auto';
    this.cache.set(name, audio);
    return audio;
  }
}

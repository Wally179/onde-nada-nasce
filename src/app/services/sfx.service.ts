import { Injectable, inject } from '@angular/core';
import { OWN_SONGS, SONG_MS } from '../engine/fita';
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
  | 'caixa-toque' | 'caixa-estalo' | 'orelhao-ocupado' | 'orelhao-cai' | 'passos-cima'
  | 'fita-lenta' | 'fita-barulho' | 'fita-forro'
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
    const level = Math.min(1, Math.max(0, this.settings.sfxVolume() * volume));
    const own = OWN_SONGS[name];
    if (own) this.playOwn(own, name, level);
    else this.start(this.load(name).cloneNode(true) as HTMLAudioElement, level);
  }

  private song: HTMLAudioElement | null = null;

  /** A música do jogador, se o arquivo estiver lá; se não, o efeito original. Uma de cada vez. */
  private playOwn(src: string, fallback: SfxName, level: number): void {
    // a mesma música ainda tocando segue dali, sem voltar ao começo
    if (this.song && !this.song.paused && this.song.src.endsWith(src)) return;
    this.song?.pause();
    const song = (this.song = new Audio(src));
    song.onerror = () => this.start(this.load(fallback).cloneNode(true) as HTMLAudioElement, level);
    this.start(song, level);
    setTimeout(() => song.pause(), SONG_MS);
  }

  private start(audio: HTMLAudioElement, level: number): void {
    audio.volume = level;
    audio.play().catch(() => {}); // antes do primeiro clique o navegador pode recusar; tudo bem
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

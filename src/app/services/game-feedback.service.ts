import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { GameService } from './game.service';
import { SfxService } from './sfx.service';

/** Reação visual curta que a tela de jogo mostra por cima da cena. */
export type FeedbackFlash = 'dano' | 'sanidade' | null;

const FLASH_MS = 450;
const ITEM_GLOW_MS = 1800;
// Abaixo destes valores começam os sussurros e a respiração pesada
const WHISPER_SANITY = 30;
const BREATH_STAMINA = 25;
// Intervalo aleatório entre sussurros (ms)
const WHISPER_MIN_MS = 18000;
const WHISPER_MAX_MS = 40000;
const BREATH_EVERY_MS = 9000;

/**
 * Transforma mudanças do estado do jogo em som e efeitos de tela: dano, perda de sanidade,
 * item novo, ficha gasta; e, com sanidade ou fôlego baixos, sussurros e respiração pesada.
 * Só fica ativo enquanto a tela de jogo chama `start()` (e `stop()` ao sair).
 */
@Injectable({ providedIn: 'root' })
export class GameFeedbackService {
  private readonly game = inject(GameService);
  private readonly sfx = inject(SfxService);

  readonly flash = signal<FeedbackFlash>(null);
  readonly itemGlow = signal(false);

  private active = false;
  private last = this.snapshot();
  private flashTimer: ReturnType<typeof setTimeout> | null = null;
  private glowTimer: ReturnType<typeof setTimeout> | null = null;
  private whisperTimer: ReturnType<typeof setTimeout> | null = null;
  private breathTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    effect(() => {
      const now = {
        hp: this.game.stats().hp,
        sanity: this.game.stats().sanity,
        stamina: this.game.stats().stamina,
        items: this.game.inventory().length,
        tokens: this.game.payphoneTokens(),
      };
      untracked(() => this.react(now));
    });
  }

  /** A tela de jogo abriu: passa a reagir a partir do estado atual (sem tocar nada pelo save carregado). */
  start(): void {
    this.active = true;
    this.last = this.snapshot();
    this.updateLoops();
  }

  stop(): void {
    this.active = false;
    this.clearLoops();
    this.flash.set(null);
    this.itemGlow.set(false);
  }

  private snapshot() {
    const s = this.game.stats();
    return { hp: s.hp, sanity: s.sanity, stamina: s.stamina, items: this.game.inventory().length, tokens: this.game.payphoneTokens() };
  }

  private react(now: ReturnType<GameFeedbackService['snapshot']>): void {
    const before = this.last;
    this.last = now;
    if (!this.active) return;

    if (now.hp < before.hp) {
      this.sfx.play('dano', 0.8);
      this.showFlash('dano');
    } else if (now.sanity < before.sanity) {
      this.sfx.play('sanidade', 0.7);
      this.showFlash('sanidade');
    }
    if (now.items > before.items) {
      this.sfx.play('item', 0.6);
      this.itemGlow.set(true);
      if (this.glowTimer) clearTimeout(this.glowTimer);
      this.glowTimer = setTimeout(() => this.itemGlow.set(false), ITEM_GLOW_MS);
    }
    if (now.tokens < before.tokens) this.sfx.play('ficha', 0.7);
    this.updateLoops();
  }

  private showFlash(kind: FeedbackFlash): void {
    this.flash.set(kind);
    if (this.flashTimer) clearTimeout(this.flashTimer);
    this.flashTimer = setTimeout(() => this.flash.set(null), FLASH_MS);
  }

  /** Liga ou desliga sussurros e respiração conforme sanidade e fôlego. */
  private updateLoops(): void {
    const { sanity, stamina } = this.last;
    if (this.active && sanity <= WHISPER_SANITY) {
      if (!this.whisperTimer) this.scheduleWhisper();
    } else if (this.whisperTimer) {
      clearTimeout(this.whisperTimer);
      this.whisperTimer = null;
    }
    if (this.active && stamina <= BREATH_STAMINA) {
      this.breathTimer ??= setInterval(() => this.sfx.play('respiracao', 0.5), BREATH_EVERY_MS);
    } else if (this.breathTimer) {
      clearInterval(this.breathTimer);
      this.breathTimer = null;
    }
  }

  private scheduleWhisper(): void {
    const wait = WHISPER_MIN_MS + Math.random() * (WHISPER_MAX_MS - WHISPER_MIN_MS);
    this.whisperTimer = setTimeout(() => {
      this.sfx.play(Math.random() < 0.5 ? 'sussurro-esq' : 'sussurro-dir', 0.55);
      this.scheduleWhisper();
    }, wait);
  }

  private clearLoops(): void {
    if (this.whisperTimer) clearTimeout(this.whisperTimer);
    if (this.breathTimer) clearInterval(this.breathTimer);
    this.whisperTimer = null;
    this.breathTimer = null;
  }
}

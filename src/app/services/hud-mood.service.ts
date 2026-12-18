import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { GameService } from './game.service';
import { StoryNode } from '../types/game';
import storyDataRaw from '../data/storyData.json';

const storyNodes = storyDataRaw.nodes as unknown as Record<string, StoryNode>;

/** Expressões exportadas por tools/pixelart/personagens/sc_hud.py */
export type HudExpression =
  | 'neutro' | 'feliz' | 'raiva' | 'medo' | 'triste' | 'surpreso' | 'dor' | 'cansado' | 'combate';
export type HudBodyLoop = 'idle' | 'vento' | 'tremor';

/** Personagens que já têm loops de HUD em /assets/characters/<id>/hud/ */
const HUD_CHARACTERS: Record<string, { cabeloSolto: boolean; corpo: boolean }> = {
  mecanica: { cabeloSolto: true, corpo: true },
  frentista: { cabeloSolto: false, corpo: true },
  muro: { cabeloSolto: false, corpo: true },
  'prota-m': { cabeloSolto: false, corpo: true },
  'prota-f': { cabeloSolto: true, corpo: true },
  'prota-nb': { cabeloSolto: false, corpo: true },
};

/** Arte do protagonista por apresentação escolhida na criação; cai no masculino se faltar arte. */
const PROTAGONISTA: Record<string, string> = {
  Masculino: 'prota-m',
  Feminino: 'prota-f',
  'Não Binario': 'prota-nb',
};

/** Lugares abertos ganham vento mesmo sem o campo `vento` no nó. */
const LUGAR_COM_VENTO = /posto|estrada|rodovi|terra|campo|ponte|telhado|pra[çc]a|rua/i;

/**
 * Decide a expressão do rosto e o loop do corpo no HUD a partir do estado do jogo.
 * Prioridade: reação curta (dano, susto) > combate > sanidade > vida > fôlego > neutro.
 */
@Injectable({ providedIn: 'root' })
export class HudMoodService {
  private readonly game = inject(GameService);

  /** Reação curta disparada por queda brusca de vida ou sanidade. */
  private readonly reacao = signal<HudExpression | null>(null);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ultimo = { hp: this.game.stats().hp, sanity: this.game.stats().sanity };

  readonly node = computed<StoryNode | null>(() => {
    return storyNodes[this.game.currentNodeId()] ?? null;
  });

  readonly vento = computed(() => {
    const n = this.node();
    if (!n) return false;
    return n.vento ?? LUGAR_COM_VENTO.test(n.location);
  });

  readonly expression = computed<HudExpression>(() => {
    const r = this.reacao();
    if (r) return r;
    if (this.node()?.combate) return 'combate';
    const { sanity, stamina } = this.game.stats();
    const hp = this.game.hpPercent();
    if (sanity <= 20) return 'medo';
    if (hp <= 30) return 'dor';
    if (stamina <= 25) return 'cansado';
    if (sanity <= 45) return 'triste';
    return 'neutro';
  });

  readonly bodyLoop = computed<HudBodyLoop>(() => {
    if (this.game.stats().sanity <= 25) return 'tremor';
    return this.vento() ? 'vento' : 'idle';
  });

  constructor() {
    effect(() => {
      const { hp, sanity } = this.game.stats();
      const antes = this.ultimo;
      this.ultimo = { hp, sanity };
      if (hp < antes.hp) this.pulsa('dor', 1400);
      else if (sanity <= antes.sanity - 5) this.pulsa('surpreso', 1200);
    });
  }

  private pulsa(e: HudExpression, ms: number) {
    this.reacao.set(e);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.reacao.set(null), ms);
  }

  /** id do protagonista para o HUD do jogador, conforme a criação de personagem. */
  readonly playerId = computed(() => {
    const id = PROTAGONISTA[this.game.playerProfile()?.gender ?? ''] ?? 'prota-m';
    return id in HUD_CHARACTERS ? id : 'prota-m';
  });

  hasHud(id: string): boolean {
    return id in HUD_CHARACTERS;
  }

  faceSrc(id: string, expr: HudExpression = this.expression()): string {
    const c = HUD_CHARACTERS[id];
    if (!c) return '';
    const vento = c.cabeloSolto && this.vento() ? '-vento' : '';
    return `/assets/characters/${id}/hud/rosto-${expr}${vento}.webp`;
  }

  bodySrc(id: string): string {
    return HUD_CHARACTERS[id]?.corpo ? `/assets/characters/${id}/hud/corpo-${this.bodyLoop()}.webp` : '';
  }
}

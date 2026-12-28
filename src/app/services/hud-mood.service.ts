import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { GameService } from './game.service';
import { StoryNode } from '../types/game';
import { getNode } from '../data/story';
import { resolveSetting } from '../engine/story-engine';

/** Expressões exportadas por tools/pixelart/personagens/sc_hud.py */
export type HudExpression =
  | 'neutro' | 'feliz' | 'raiva' | 'medo' | 'triste' | 'surpreso' | 'dor' | 'cansado' | 'combate';
export type HudBodyLoop = 'idle' | 'vento' | 'tremor';

/** Personagens que já têm loops de HUD em /assets/characters/<id>/hud/ */
const HUD_CHARACTERS: Record<string, { cabeloSolto: boolean; corpo: boolean }> = {
  mecanica: { cabeloSolto: true, corpo: true },
  frentista: { cabeloSolto: false, corpo: true },
  cambista: { cabeloSolto: false, corpo: true },
  muro: { cabeloSolto: false, corpo: true },
  'prota-m': { cabeloSolto: false, corpo: true },
  'prota-f': { cabeloSolto: true, corpo: true },
  'prota-nb': { cabeloSolto: false, corpo: true },
};

/** NPCs de cena que usam a arte de outro id. */
const ART_OF: Record<string, string> = { vendedor_posto: 'frentista', cambistas: 'cambista' };
const artId = (id: string) => ART_OF[id] ?? id;

/** Arte do protagonista por apresentação escolhida na criação; cai no masculino se faltar arte. */
const PROTAGONISTA: Record<string, string> = {
  Masculino: 'prota-m',
  Feminino: 'prota-f',
  'Não Binario': 'prota-nb',
};

/** id da arte do protagonista para uma apresentação (cai no masculino se faltar arte). */
export function protagonistaId(gender: string | undefined): string {
  const id = PROTAGONISTA[gender ?? ''] ?? 'prota-m';
  return id in HUD_CHARACTERS ? id : 'prota-m';
}

/** Lugares abertos ganham vento mesmo sem o campo `vento` no nó. */
const LUGAR_COM_VENTO = /posto|estrada|rodovi|terra|campo|ponte|telhado|pra[çc]a|rua/i;

/**
 * Decide a expressão do rosto e o loop do corpo no HUD a partir do estado do jogo.
 * Reações curtas: dor (dano), raiva (dano em combate), surpreso (susto), feliz (item ou sanidade de volta).
 * Prioridade: reação curta > combate > sanidade > vida > fôlego > neutro.
 */
@Injectable({ providedIn: 'root' })
export class HudMoodService {
  private readonly game = inject(GameService);

  /** Reação curta disparada por queda brusca de vida ou sanidade. */
  private readonly reacao = signal<HudExpression | null>(null);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ultimo = { hp: this.game.stats().hp, sanity: this.game.stats().sanity, itens: this.game.inventory().length };

  readonly node = computed<StoryNode | null>(() => {
    return getNode(this.game.currentNodeId());
  });

  readonly vento = computed(() => {
    const n = this.node();
    if (!n) return false;
    // o lugar pode mudar conforme o estado (ex.: a cena acontece no quarto dela), então usa o lugar resolvido
    return n.vento ?? LUGAR_COM_VENTO.test(resolveSetting(n, this.game.engineState()).location);
  });

  readonly expression = computed<HudExpression>(() => {
    const r = this.reacao();
    if (r) return r;
    if (this.node()?.chase) return this.game.stats().stamina <= 25 ? 'cansado' : 'medo';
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
      const itens = this.game.inventory().length;
      const antes = this.ultimo;
      this.ultimo = { hp, sanity, itens };
      // apanhando em combate o rosto fecha de raiva; fora dele, dor
      if (hp < antes.hp) this.pulsa(untracked(() => this.node()?.combate) ? 'raiva' : 'dor', 1400);
      else if (sanity <= antes.sanity - 5) this.pulsa('surpreso', 1200);
      else if (sanity > antes.sanity || itens > antes.itens) this.pulsa('feliz', 1200);
    });
  }

  private pulsa(e: HudExpression, ms: number) {
    this.reacao.set(e);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.reacao.set(null), ms);
  }

  /** id do protagonista para o HUD do jogador, conforme a criação de personagem. */
  readonly playerId = computed(() => protagonistaId(this.game.playerProfile()?.gender));

  hasHud(id: string): boolean {
    return artId(id) in HUD_CHARACTERS;
  }

  faceSrc(id: string, expr: HudExpression = this.expression()): string {
    const c = HUD_CHARACTERS[artId(id)];
    if (!c) return '';
    const vento = c.cabeloSolto && this.vento() ? '-vento' : '';
    return `/assets/characters/${artId(id)}/hud/rosto-${expr}${vento}.webp`;
  }

  bodySrc(id: string): string {
    return HUD_CHARACTERS[artId(id)]?.corpo ? `/assets/characters/${artId(id)}/hud/corpo-${this.bodyLoop()}.webp` : '';
  }
}

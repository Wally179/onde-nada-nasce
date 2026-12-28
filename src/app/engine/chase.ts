/**
 * A fuga: o Nada vem atrás e cada escolha o afasta ou o aproxima. Funções puras.
 * Quando ele alcança, tira sanidade de todos; de quem já perdeu demais, começa a ferir o corpo.
 */
import type { StoryNode } from '../types/game';
import type { ChaseState, CompanionHarm, WorldState } from '../types/world';
import type { EngineState } from './story-engine';

/** Distância máxima que dá para abrir do Nada. */
export const CHASE_MAX_DISTANCE = 3;
const DEFAULT_START = 1;
/** Depois de tocar, o Nada recua só isto. */
const DISTANCE_AFTER_TOUCH = 1;
const TOUCH_SANITY = 10;
const TOUCH_HP = 10;
/** Sanidade perdida na fuga a partir da qual o toque passa a rasgar a pele. */
export const SANITY_LOST_TO_BLEED = 10;

/** Vida máxima de cada companheiro (igual ao perfil do NPC). */
export const COMPANION_MAX_HP: Record<string, number> = { muro: 30, mecanica: 20 };

/** Com 0 de vida e ainda no grupo: voltou da névoa e precisa de socorro. */
export function isDying(world: WorldState, id: string): boolean {
  return world.party.includes(id) && (world.companionHarm[id]?.hp ?? 0) >= (COMPANION_MAX_HP[id] ?? Infinity);
}

/** Deixa os companheiros com a vida indicada, sem mexer no resto do estado deles. */
export function setCompanionHp(harm: WorldState['companionHarm'], hp: Record<string, number>): WorldState['companionHarm'] {
  const changed = Object.entries(hp).map(([id, left]) => [id, { ...(harm[id] ?? { sanity: 0 }), hp: (COMPANION_MAX_HP[id] ?? 0) - left }]);
  return { ...harm, ...Object.fromEntries(changed) };
}

const TOUCH_TEXT = {
  alone: 'Ele te alcança. Não há dor. Por um instante você não lembra por que está correndo, nem de quem são essas pernas.',
  group: 'Ele alcança vocês. Não há dor. Por um instante ninguém lembra por que está correndo, nem de quem são essas pernas.',
};
const BLEED_TEXT = {
  alone: 'Ele te alcança de novo, e agora o corpo sente. Uma nuvem fina de pétalas de rosa, afiadas como navalha, atravessa você sem pressa. Quando passa, a pele se abre em dezenas de riscos. Só então vem o sangue.',
  group: 'Ele alcança vocês de novo, e agora o corpo sente. Uma nuvem fina de pétalas de rosa, afiadas como navalha, atravessa o grupo sem pressa. Quando passa, a pele se abre em dezenas de riscos. Só então vem o sangue.',
};
const FALLEN_TEXT: Record<string, string> = {
  muro: 'O Muro cai de joelhos. As pétalas se fecham em volta dele, e quando se abrem só há névoa.',
  mecanica: 'A Mecânica solta um som curto, de surpresa. As pétalas se fecham em volta dela, e quando se abrem só há névoa.',
};

/** Fatos da viagem e da fuga que só valem para quem estava lá. */
const RUNNER_FLAGS = [
  'furou_fila', 'afastou_cambistas', 'segurou_a_mao_do_muro', 'segurou_a_mao_da_mecanica', 'releu_carta_na_descida', 'viu_o_nada', 'muro_exausto', 'largou_a_carta_na_fuga',
  'atirou_no_nada', 'apagou_a_foto', 'tocou_a_fita', 'chamou_muro_pelo_nome', 'chamou_mecanica_pelo_nome', 'disse_o_proprio_nome', 'encarou_o_nada',
  'ficou_sem_sapato', 'perdeu_a_sombra', 'abriu_a_mochila', 'ignorou_a_mochila', 'soltou_o_cachorro', 'deixou_o_cachorro', 'deixou_o_muro_no_chao',
  'chamou_muro_na_casa', 'chamou_mecanica_na_casa', 'muro_salvo', 'mecanica_salva', 'muro_morreu', 'mecanica_morreu',
  'perdeu_muro', 'perdeu_mecanica', 'abandonou_muro', 'abandonou_mecanica', 'chegou_na_casa_da_tocha',
  'cambista_avisou', 'cambista_contou_de_quem_voltou', 'balconista_contou_do_dono', 'nair_euforica', 'nair_contou_do_irmao', 'mecanica_dormiu_no_ombro', 'trocou_de_lugar_com_o_muro',
  'escutou_a_porta', 'abriu_a_porta', 'motorista_confessou', 'almocou_na_parada',
  'carroceiro_trouxe_nada', 'carroceiro_falou_da_tia', 'cavalo_tem_medo_de_nada', 'muro_contou_a_gente', 'mecanica_deu_a_mao_na_carroca',
  'abriu_a_porta_da_casa', 'viu_a_casa_acesa',
];

/** Cenas e lugares da república: o que o irmão pegou ou gastou ali continua gasto. */
const HOME_KEY = /^(lugar_(quarto|sala|oficina)|cap1_(republica|dialogo|sala|madrugada))/;

/** Na estrada, o Caçula é outra pessoa: pode perguntar e examinar de novo o que o irmão já tinha visto. */
export function forgetRoad(usedOptions: string[]): string[] {
  return usedOptions.filter(key => HOME_KEY.test(key));
}

/** O Caçula não viveu a fuga do irmão: os fatos dela passam a ser "irmao_...", sem se perder. */
export function handOverChaseFlags(flags: Record<string, boolean>): Record<string, boolean> {
  return Object.fromEntries(Object.entries(flags).map(([f, v]) => [RUNNER_FLAGS.includes(f) ? `irmao_${f}` : f, v]));
}

export function enterChase(current: ChaseState | null, rule: StoryNode['chase']): ChaseState | null {
  if (!rule) return null;
  if (rule.start !== undefined || !current) return { distance: rule.start ?? DEFAULT_START, sanityLost: 0 };
  return current;
}

export function moveChase(chase: ChaseState | null, delta: number, sanityLost: number): ChaseState | null {
  if (!chase) return null;
  return {
    ...chase,
    distance: Math.min(CHASE_MAX_DISTANCE, Math.max(0, chase.distance + delta)),
    sanityLost: chase.sanityLost + sanityLost,
  };
}

/** Se o Nada alcançou o grupo, aplica o toque no jogador e em quem está com ele. */
export function resolveTouch(state: EngineState): { state: EngineState; log: string[] } {
  const { chase, party } = state.world;
  if (!chase || chase.distance > 0) return { state, log: [] };

  const bleeds = chase.sanityLost >= SANITY_LOST_TO_BLEED;
  const hpLoss = bleeds ? TOUCH_HP : 0;
  const harm: Record<string, CompanionHarm> = { ...state.world.companionHarm };
  for (const id of party) {
    const before = harm[id] ?? { hp: 0, sanity: 0 };
    harm[id] = { ...before, hp: before.hp + hpLoss, sanity: Math.min(100, before.sanity + TOUCH_SANITY) };
  }
  const fallen = party.filter(id => harm[id].hp >= (COMPANION_MAX_HP[id] ?? Infinity));
  const lostFlags = Object.fromEntries(fallen.map(id => [`perdeu_${id}`, true]));
  const text = bleeds ? BLEED_TEXT : TOUCH_TEXT;

  return {
    state: {
      ...state,
      stats: {
        ...state.stats,
        sanity: Math.max(0, state.stats.sanity - TOUCH_SANITY),
        hp: Math.max(0, state.stats.hp - hpLoss),
      },
      world: {
        ...state.world,
        flags: { ...state.world.flags, ...lostFlags },
        party: party.filter(id => !fallen.includes(id)),
        companionHarm: harm,
        chase: { ...chase, distance: DISTANCE_AFTER_TOUCH, sanityLost: chase.sanityLost + TOUCH_SANITY },
      },
    },
    log: [party.length ? text.group : text.alone, ...fallen.map(id => FALLEN_TEXT[id] ?? '').filter(Boolean)],
  };
}

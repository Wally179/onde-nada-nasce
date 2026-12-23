/**
 * Motor da história: lê o estado do mundo e decide o que cada cena mostra e o que cada escolha muda.
 * Só funções puras, sem Angular: recebe um EngineState e devolve um novo (nunca altera o original).
 */
import type { StoryNode, StoryOption } from '../types/game';
import type {
  Comparison, Condition, Effects, OptionOutcome, RelAxis, Relationship, StatKey, WorldState,
} from '../types/world';
import type { RollTier } from './dice';
import { CHASE_MAX_DISTANCE, enterChase, moveChase, resolveTouch } from './chase';

export type EngineStats = Record<StatKey, number> & { maxHp: number };

export type EngineState = {
  world: WorldState;
  inventory: string[];
  stats: EngineStats;
  tokens: number;
};

export type VisibleOption = { option: StoryOption; locked: boolean };

/** Ação da cena que não vira botão: o jogador chega nela escrevendo na ação livre. */
export type SceneAction = { id: string; text: string; available: boolean; hint?: string };

/** Máximo de botões de opção numa cena; o resto fica na ação livre. */
export const MAX_BUTTON_OPTIONS = 4;

export type ChoiceResult = {
  state: EngineState;
  /** Linhas para a narrativa (resultado da escolha). */
  log: string[];
  /** Próxima cena, ou null para continuar na mesma. */
  nextId: string | null;
};

const REL_AXES: RelAxis[] = ['confianca', 'afeto', 'tensao'];
const REL_MIN = 0;
const REL_MAX = 100;

/** Como cada NPC começa a história em relação ao protagonista. */
export const INITIAL_RELATIONS: Record<string, Relationship> = {
  muro: { confianca: 40, afeto: 40, tensao: 10 },
  mecanica: { confianca: 35, afeto: 40, tensao: 10 },
};

const NEUTRAL_RELATION: Relationship = { confianca: 30, afeto: 30, tensao: 10 };

export function createWorld(): WorldState {
  return {
    flags: {},
    party: [],
    relations: structuredCloneRelations(INITIAL_RELATIONS),
    visited: [],
    usedOptions: [],
    chase: null,
    companionHarm: {},
  };
}

/** Completa um mundo vindo de um save antigo ou parcial. */
export function normalizeWorld(world: Partial<WorldState> | null | undefined, legacyCompanion?: string | null): WorldState {
  const base = createWorld();
  const party = world?.party ?? (legacyCompanion ? [legacyCompanion.toLowerCase()] : []);
  return {
    flags: { ...base.flags, ...(world?.flags ?? {}) },
    party: [...party],
    relations: { ...base.relations, ...structuredCloneRelations(world?.relations ?? {}) },
    visited: [...(world?.visited ?? [])],
    usedOptions: [...(world?.usedOptions ?? [])],
    chase: world?.chase ? { ...world.chase } : null,
    companionHarm: { ...(world?.companionHarm ?? {}) },
  };
}

function structuredCloneRelations(rel: Record<string, Relationship>): Record<string, Relationship> {
  const out: Record<string, Relationship> = {};
  for (const [id, r] of Object.entries(rel)) out[id] = { ...r };
  return out;
}

export function relationOf(world: WorldState, npcId: string): Relationship {
  return world.relations[npcId] ?? NEUTRAL_RELATION;
}

// ---------- Condições ----------

const COMPARISON_RE = /^\s*(>=|<=|==|!=|>|<)?\s*(-?\d+(?:\.\d+)?)\s*$/;

export function compare(value: number, cmp: Comparison): boolean {
  if (typeof cmp === 'number') return value >= cmp;
  const m = COMPARISON_RE.exec(cmp);
  if (!m) throw new Error(`Comparação inválida: "${cmp}"`);
  const target = Number(m[2]);
  switch (m[1] ?? '>=') {
    case '>': return value > target;
    case '<': return value < target;
    case '<=': return value <= target;
    case '==': return value === target;
    case '!=': return value !== target;
    default: return value >= target;
  }
}

const asList = (v: string | string[] | undefined): string[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function checkCondition(cond: Condition | undefined, state: EngineState): boolean {
  if (!cond) return true;
  const { world, inventory, stats } = state;

  if (cond.hasItem !== undefined && !inventory.includes(cond.hasItem)) return false;
  if (cond.lacksItem !== undefined && inventory.includes(cond.lacksItem)) return false;
  if (!asList(cond.flag).every(f => world.flags[f] === true)) return false;
  if (asList(cond.notFlag).some(f => world.flags[f] === true)) return false;
  if (cond.inParty !== undefined && !world.party.includes(cond.inParty)) return false;
  if (cond.notInParty !== undefined && world.party.includes(cond.notInParty)) return false;
  if (cond.partySize !== undefined && !compare(world.party.length, cond.partySize)) return false;
  if (cond.tokens !== undefined && !compare(state.tokens, cond.tokens)) return false;
  if (cond.visited !== undefined && !world.visited.includes(cond.visited)) return false;
  if (cond.notVisited !== undefined && world.visited.includes(cond.notVisited)) return false;

  for (const [npcId, axes] of Object.entries(cond.rel ?? {})) {
    const rel = relationOf(world, npcId);
    for (const axis of REL_AXES) {
      const cmp = axes[axis];
      if (cmp !== undefined && !compare(rel[axis], cmp)) return false;
    }
  }
  for (const [stat, cmp] of Object.entries(cond.stat ?? {}) as [StatKey, Comparison][]) {
    if (!compare(stats[stat], cmp)) return false;
  }
  if (cond.any && !cond.any.some(c => checkCondition(c, state))) return false;
  return true;
}

// ---------- Efeitos ----------

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const unique = (list: string[]) => [...new Set(list)];

export function applyEffects(state: EngineState, effects: Effects | undefined): EngineState {
  if (!effects) return state;
  const { world } = state;

  const flags = { ...world.flags };
  for (const f of effects.set ?? []) flags[f] = true;
  for (const f of effects.unset ?? []) delete flags[f];

  const relations = structuredCloneRelations(world.relations);
  for (const [npcId, deltas] of Object.entries(effects.rel ?? {})) {
    const current = { ...relationOf(world, npcId) };
    for (const axis of REL_AXES) {
      const d = deltas[axis];
      if (d !== undefined) current[axis] = clamp(current[axis] + d, REL_MIN, REL_MAX);
    }
    relations[npcId] = current;
  }

  let party = effects.party ? [...effects.party] : [...world.party];
  party = unique([...party, ...(effects.joinParty ?? [])]);
  party = party.filter(p => !(effects.leaveParty ?? []).includes(p));

  let inventory = unique([...state.inventory, ...(effects.addItem ?? [])]);
  inventory = inventory.filter(i => !(effects.removeItem ?? []).includes(i));

  const stats = { ...state.stats };
  if (effects.hp) stats.hp = clamp(stats.hp + effects.hp, 0, stats.maxHp);
  if (effects.sanity) stats.sanity = clamp(stats.sanity + effects.sanity, 0, 100);
  if (effects.stamina) stats.stamina = clamp(stats.stamina + effects.stamina, 0, 100);

  const tokens = Math.max(0, state.tokens + (effects.tokens ?? 0));

  const chase = moveChase(world.chase, effects.chase ?? 0, Math.max(0, state.stats.sanity - stats.sanity));

  return { world: { ...world, flags, relations, party, chase }, inventory, stats, tokens };
}

// ---------- Cenas ----------

/** Marca a cena como visitada, começa/continua/encerra a fuga e aplica onEnter na primeira visita. */
export function enterNode(state: EngineState, node: StoryNode): EngineState {
  const firstVisit = !state.world.visited.includes(node.id);
  const withVisit: EngineState = {
    ...state,
    world: { ...state.world, visited: [...state.world.visited, node.id], chase: enterChase(state.world.chase, node.chase) },
  };
  return firstVisit ? applyEffects(withVisit, node.onEnter) : withVisit;
}

export function resolveDescription(node: StoryNode, state: EngineState): string {
  const variants = (node.variants ?? []).filter(v => checkCondition(v.when, state));
  const replacement = variants.find(v => (v.mode ?? 'replace') === 'replace');
  const prepended = variants.filter(v => v.mode === 'prepend').map(v => v.text);
  const appended = variants.filter(v => v.mode === 'append').map(v => v.text);
  return [...prepended, replacement?.text ?? node.baseDescription, ...appended].join('\n\n');
}

export type SceneSetting = Pick<StoryNode, 'location' | 'image' | 'imageTenso' | 'ambience' | 'ambienceTenso'>;

/** Onde a cena acontece agora: o lugar base da cena, trocado pela primeira variação de lugar que bater. */
export function resolveSetting(node: StoryNode, state: EngineState): SceneSetting {
  const base: SceneSetting = {
    location: node.location, image: node.image, imageTenso: node.imageTenso,
    ambience: node.ambience, ambienceTenso: node.ambienceTenso,
  };
  const match = (node.settings ?? []).find(v => checkCondition(v.when, state));
  if (!match) return base;
  const { when: _when, ...overrides } = match;
  return { ...base, ...overrides };
}

const usedKey = (nodeId: string, optionId: string) => `${nodeId}:${optionId}`;

export function visibleOptions(node: StoryNode, state: EngineState): VisibleOption[] {
  const out: VisibleOption[] = [];
  for (const option of node.options) {
    const singleUse = option.once || option.stay;
    if (singleUse && state.world.usedOptions.includes(usedKey(node.id, option.id))) continue;
    if (checkCondition(option.requires, state)) out.push({ option, locked: false });
    else if (option.lockedHint) out.push({ option, locked: true });
  }
  return out;
}

/** Opções que aparecem como botão. */
export function buttonOptions(node: StoryNode, state: EngineState): VisibleOption[] {
  return visibleOptions(node, state).filter(v => !v.option.hidden);
}

/** Opções escondidas (só pela ação livre), para o Mestre reconhecer quando o jogador as descreve. */
export function sceneActions(node: StoryNode, state: EngineState): SceneAction[] {
  return visibleOptions(node, state)
    .filter(v => v.option.hidden)
    .map(({ option, locked }) => ({ id: option.id, text: option.text, available: !locked, hint: option.lockedHint }));
}

/** Único lugar que decide como uma escolha termina: pelo dado (`check`) ou pela primeira condição que bater. */
export function decideOutcome(option: StoryOption, state: EngineState, tier?: RollTier): OptionOutcome | undefined {
  if (option.check) {
    if (!tier) throw new Error(`A opção "${option.id}" pede uma rolagem de dado.`);
    const results = option.check.results[tier];
    return Array.isArray(results) ? results.find(o => checkCondition(o.when, state)) : results;
  }
  return (option.outcomes ?? []).find(o => checkCondition(o.when, state));
}

export function chooseOption(state: EngineState, node: StoryNode, option: StoryOption, tier?: RollTier): ChoiceResult {
  const log: string[] = [];
  let next = applyEffects(state, option.effects);
  if (option.result) log.push(option.result);

  let nextId: string | null = option.stay ? null : option.nextId ?? null;
  const outcome = decideOutcome(option, state, tier);
  if (outcome) {
    next = applyEffects(next, outcome.effects);
    if (outcome.result) log.push(outcome.result);
    if (outcome.nextId) nextId = outcome.nextId;
  }

  if (option.once || option.stay) {
    next = {
      ...next,
      world: { ...next.world, usedOptions: [...next.world.usedOptions, usedKey(node.id, option.id)] },
    };
  }
  const touch = resolveTouch(next);
  if (touch.log.length) return { state: touch.state, log: [...log, ...touch.log], nextId: touch.state.stats.hp <= 0 ? 'death' : nextId };
  return { state: next, log, nextId: next.stats.hp <= 0 ? 'death' : nextId };
}

/** Quanto cada desfecho do dado afasta (positivo) ou aproxima o Nada; número apagado = ele alcança. */
const CHASE_BY_TIER: Record<RollTier, number> = { sucesso: 1, preco: 0, falha: -1, apagado: -CHASE_MAX_DISTANCE };

/** Uma ação livre durante a fuga também gasta tempo: o dado (ou, sem ele, o Mestre) diz se o Nada chega mais perto. */
export function chaseAfterFreeAction(state: EngineState, approved: boolean, tier?: RollTier): { state: EngineState; log: string[] } {
  const chase = tier ? CHASE_BY_TIER[tier] : approved ? 0 : -1;
  if (!state.world.chase || chase === 0) return { state, log: [] };
  return resolveTouch(applyEffects(state, { chase }));
}

/** NPCs fisicamente na cena: os da cena mais quem está no grupo do jogador. */
export function presentNpcs(node: StoryNode, world: WorldState): string[] {
  return unique([...node.npcsPresentes, ...world.party]);
}

/** Resumo do estado em português para o Mestre (IA) não contradizer o que já aconteceu. */
export function describeWorldForAI(state: EngineState, npcNames: Record<string, string>): string {
  const name = (id: string) => npcNames[id] ?? id;
  const party = state.world.party.length ? state.world.party.map(name).join(' e ') : 'ninguém (sozinho)';
  const flags = Object.keys(state.world.flags).filter(f => state.world.flags[f]);
  const relations = Object.entries(state.world.relations)
    .map(([id, r]) => `${name(id)}: confiança ${r.confianca}, afeto ${r.afeto}, tensão ${r.tensao}`);
  return [
    `Grupo atual: ${party}.`,
    `Relações (0 a 100): ${relations.join('; ')}.`,
    ...(state.world.chase ? [`FUGA EM ANDAMENTO: o grupo corre e a ameaça está a ${state.world.chase.distance} passo(s). Não há tempo para nada demorado.`] : []),
    `Fatos que já aconteceram: ${flags.length ? flags.join(', ') : 'nenhum'}.`,
    `Inventário: ${state.inventory.join(', ') || 'vazio'}. Itens fora desta lista NÃO estão com o jogador.`,
  ].join('\n');
}

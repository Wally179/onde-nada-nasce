/**
 * A cena se reavalia depois do que o jogador faz: o Mestre (IA) diz o que foi conseguido e o que perdeu o sentido,
 * e estas funções puras aplicam só o que não quebra a história.
 */
import type { StoryNode } from '../types/game';
import type { SceneEdits, SceneGoal } from '../types/world';
import { ChoiceResult, EngineState, applyEffects, buttonOptions, checkCondition } from './story-engine';

export type SceneReview = {
  /** Objetivos da cena que o jogador já alcançou. */
  goals: string[];
  /** Opções que não fazem mais sentido. */
  remove: string[];
  /** Texto novo para opções que ainda valem, mas não com as mesmas palavras. */
  rewrite: Record<string, string>;
  /** Uma frase com a situação atual, se ela mudou. */
  now: string | null;
};

const NO_EDITS: SceneEdits = { removed: [], texts: {}, now: null };

export function openGoals(node: StoryNode, state: EngineState): SceneGoal[] {
  const done = (g: SceneGoal) => !!g.set?.length && g.set.every(f => state.world.flags[f]);
  return (node.goals ?? []).filter(g => !done(g) && checkCondition(g.when, state));
}

const unlockedButtons = (node: StoryNode, state: EngineState) =>
  buttonOptions(node, state).filter(v => !v.locked).map(v => v.option);

/** Na fuga só interessam os objetivos; fora dela, uma saída única não tem o que reavaliar. */
export function needsReview(node: StoryNode, state: EngineState): boolean {
  if (openGoals(node, state).length) return true;
  return !node.chase && unlockedButtons(node, state).length > 1;
}

/** Opção que dá o que outra exige (olhar a janela libera a saída): sem ela, a outra ficaria trancada para sempre. */
function unlocksAnother(node: StoryNode, option: StoryNode['options'][number]): boolean {
  const gives = option.effects?.set ?? [];
  return node.options.some(o => o !== option && [o.requires?.flag ?? []].flat().some(f => gives.includes(f)));
}

/** Tira e reescreve opções, sem nunca deixar o jogador sem um jeito de sair da cena. */
function editOptions(state: EngineState, node: StoryNode, review: SceneReview): SceneEdits {
  const current = state.world.sceneEdits[node.id] ?? NO_EDITS;
  const buttons = unlockedButtons(node, state);
  const canLeave = buttons.some(o => !o.stay && !review.remove.includes(o.id));
  const removed = buttons.filter(o => review.remove.includes(o.id) && !unlocksAnother(node, o) && (o.stay || canLeave)).map(o => o.id);
  const texts = Object.fromEntries(buttons
    .filter(o => review.rewrite[o.id] && !removed.includes(o.id))
    .map(o => [o.id, review.rewrite[o.id]]));
  return {
    removed: [...current.removed, ...removed],
    texts: { ...current.texts, ...texts },
    now: review.now ?? current.now,
  };
}

export function applyReview(state: EngineState, node: StoryNode, review: SceneReview): ChoiceResult {
  const achieved = openGoals(node, state).filter(g => review.goals.includes(g.id));
  const next = achieved.reduce((s, g) => applyEffects(applyEffects(s, { set: g.set }), g.effects), state);
  const log = achieved.flatMap(g => g.result ?? []);
  const nextId = achieved.find(g => g.nextId)?.nextId ?? null;
  if (node.chase || nextId) return { state: next, log, nextId };

  const edits = editOptions(next, node, review);
  return {
    state: { ...next, world: { ...next.world, sceneEdits: { ...next.world.sceneEdits, [node.id]: edits } } },
    log: review.now ? [...log, review.now] : log,
    nextId,
  };
}

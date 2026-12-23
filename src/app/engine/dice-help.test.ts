import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StoryNode, StoryOption } from '../types/game';
import { npcProfiles } from '../data/npcProfiles';
import { REROLL_STAMINA, judge } from './dice';
import { betterResult, helpersFor } from './dice-help';
import { buildRoll } from './option-check';
import { changeStamina, staminaOf } from './stamina';
import { EngineState, chooseOption, createWorld, enterNode } from './story-engine';

function makeState(party: string[], guests: string[] = []): EngineState {
  return {
    world: { ...createWorld(), party, guests }, inventory: [], tokens: 0,
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 2, agility: 3, intelligence: 5, charisma: 3 },
  };
}
const FAIL = 2;

test('cansar um companheiro não mexe no fôlego do jogador nem no dos outros', () => {
  const s = changeStamina(makeState(['muro', 'mecanica']), 'mecanica', -20);
  assert.deepEqual([null, 'muro', 'mecanica'].map(id => staminaOf(s, id)), [100, 100, 80]);
  assert.equal(staminaOf(changeStamina(s, 'mecanica', 500), 'mecanica'), 100);
  assert.equal(staminaOf(changeStamina(s, null, -500), null), 0);
});

test('quem está junto pode ajudar com o próprio atributo, tenha entrado no grupo ou só vindo quando chamado', () => {
  for (const s of [makeState(['muro']), makeState([], ['muro'])]) {
    const roll = buildRoll(s, 'strength', 12);
    const [helper] = helpersFor(s, roll, judge(FAIL, roll), []);
    assert.equal(helper.id, 'muro');
    assert.equal(helper.check.bonus, npcProfiles['muro'].atributos.strength);
  }
});

test('não ajuda quem já está rolando, quem já ajudou, nem com o número apagado ou a ação resolvida', () => {
  const s = makeState(['muro', 'mecanica']);
  const roll = buildRoll(s, 'charisma', 16, 'mecanica');
  const ids = (die: number, out: string[] = []) => helpersFor(s, roll, judge(die, roll), out).map(h => h.id);
  assert.deepEqual(ids(FAIL), ['muro']);
  assert.deepEqual(ids(FAIL, ['muro']), []);
  assert.deepEqual(ids(1), []);
  assert.deepEqual(ids(20), []);
});

test('sem fôlego, o companheiro aparece cansado', () => {
  const s = changeStamina(makeState(['muro']), 'muro', -(100 - REROLL_STAMINA + 1));
  const roll = buildRoll(s, 'strength', 12);
  assert.equal(helpersFor(s, roll, judge(FAIL, roll), [])[0].tired, true);
});

test('a hesitação de quem pediu não passa para quem ajuda', () => {
  const s = makeState(['muro', 'mecanica']);
  const wary = { ...s, world: { ...s.world, relations: { ...s.world.relations, mecanica: { confianca: 10, afeto: 50, tensao: 0 }, muro: { confianca: 80, afeto: 50, tensao: 0 } } } };
  const roll = buildRoll(wary, 'agility', 12, 'mecanica');
  assert.equal(roll.dc, 16);
  assert.equal(helpersFor(wary, roll, judge(FAIL, roll), [])[0].check.dc, 12);
});

test('a ajuda nunca piora o resultado', () => {
  const roll = buildRoll(makeState(['muro']), 'strength', 12);
  const price = judge(8, roll);
  assert.equal(betterResult(price, judge(1, roll)), price);
  assert.equal(betterResult(price, judge(3, roll)), price);
  assert.equal(betterResult(price, judge(19, roll)).tier, 'sucesso');
});

test('o preço em fôlego sai de quem fez a força; o descanso é de todos', () => {
  const option = {
    id: 'A', text: 'Arrombar', nextId: 'x', effects: { stamina: -10 },
    check: { stat: 'strength', dc: 12, who: 'muro', results: { sucesso: {}, preco: { effects: { stamina: -5 } }, falha: {}, apagado: {} } },
  } as StoryOption;
  const node = { id: 'cena', options: [option], npcsPresentes: [], onEnter: { stamina: 3 } } as unknown as StoryNode;
  const { state } = chooseOption(makeState(['muro']), node, option, 'preco');
  assert.deepEqual([staminaOf(state, null), staminaOf(state, 'muro')], [90, 95]);
  const rested = enterNode(state, node);
  assert.deepEqual([staminaOf(rested, null), staminaOf(rested, 'muro')], [93, 98]);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StoryNode, StoryOption } from '../types/game';
import { npcProfiles } from '../data/npcProfiles';
import { judge } from './dice';
import { buildRoll, rollForOption } from './option-check';
import { EngineState, applyEffects, chaseAfterFreeAction, chooseOption, createWorld } from './story-engine';

const base: EngineState = {
  world: createWorld(), inventory: [], tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
};
const option: StoryOption = {
  id: 'A', text: 'Empurrar', nextId: 'depois', effects: { stamina: -5 },
  check: {
    stat: 'strength', dc: 12, who: 'muro', mods: [{ when: { flag: 'cansado' }, dc: 4 }],
    results: {
      sucesso: { result: 'abre' },
      preco: { result: 'abre e dói', effects: { hp: -2 } },
      falha: [{ when: { flag: 'cansado' }, result: 'cansado demais' }, { result: 'não abre', nextId: 'outra' }],
      apagado: { result: 'não há porta', effects: { sanity: -10 } },
    },
  },
};
const node = { id: 'cena', options: [option], npcsPresentes: [] } as unknown as StoryNode;

test('o companheiro rola com o próprio atributo; sem ele, rola o jogador', () => {
  assert.equal(rollForOption(option.check!, base).bonus, npcProfiles['muro'].atributos.strength);
  assert.equal(buildRoll(base, 'strength', 12).bonus, 3);
  assert.equal(buildRoll(base, 'strength', 12, 'desconhecido').who, null);
});

test('confiança baixa faz o companheiro hesitar e sobe a dificuldade', () => {
  const distrust = applyEffects(base, { rel: { muro: { confianca: -20 } } });
  assert.deepEqual([rollForOption(option.check!, base).dc, rollForOption(option.check!, distrust).dc], [12, 16]);
  assert.equal(rollForOption(option.check!, distrust).hesitates, true);
});

test('ajustes condicionais mudam a dificuldade', () => {
  assert.equal(rollForOption(option.check!, applyEffects(base, { set: ['cansado'] })).dc, 16);
});

test('cada desfecho do dado aplica o seu resultado, depois do efeito da opção', () => {
  const roll = rollForOption(option.check!, base);
  const at = (die: number) => chooseOption(base, node, option, judge(die, { ...roll, bonus: 3 }).tier);
  assert.deepEqual([at(15).log, at(15).nextId, at(15).state.stats.stamina], [['abre'], 'depois', 95]);
  assert.equal(at(6).state.stats.hp, 18);
  assert.deepEqual([at(3).log, at(3).nextId], [['não abre'], 'outra']);
  assert.equal(at(1).state.stats.sanity, 90);
});

test('num desfecho em lista vale a primeira condição que bater', () => {
  const tired = applyEffects(base, { set: ['cansado'] });
  assert.deepEqual(chooseOption(tired, node, option, 'falha').log, ['cansado demais']);
});

test('opção com dado não pode ser resolvida sem rolar', () => {
  assert.throws(() => chooseOption(base, node, option));
});

test('na fuga, a ação livre com dado afasta, mantém, aproxima ou deixa o Nada alcançar', () => {
  const running: EngineState = { ...base, world: { ...base.world, chase: { distance: 2, sanityLost: 0 } } };
  const after = (tier: 'sucesso' | 'preco' | 'falha' | 'apagado') => chaseAfterFreeAction(running, tier === 'sucesso', tier);
  assert.deepEqual([after('sucesso'), after('preco'), after('falha')].map(r => r.state.world.chase!.distance), [3, 2, 1]);
  assert.equal(after('apagado').state.stats.sanity < 100, true);
  assert.equal(after('apagado').log.length > 0, true);
});

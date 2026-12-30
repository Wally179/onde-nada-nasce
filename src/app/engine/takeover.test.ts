import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EngineState, createWorld } from './story-engine';
import { brotherSheet, extraLifeTarget, isGameOver } from './takeover';

const state = (flags: Record<string, boolean>): EngineState => ({
  world: { ...createWorld(), flags, party: ['muro'], mural: { readings: { protege: 'x' }, conclusion: 'entrar' } },
  inventory: ['Carta da Tia Maria', '300 Cruzeiros Reais'],
  tokens: 2,
  stats: { hp: 3, maxHp: 30, sanity: 40, stamina: 10, strength: 9, agility: 9, intelligence: 9, charisma: 9 },
});

test('o irmão não herda a mochila, o grupo, o mural nem a figurinha; o recado fica', () => {
  const next = brotherSheet(state({ cap2_recado: true, cap2_fita: true, cap2_figurinha: true, mural_fogo: true, mural_conclusao_entrar: true }));
  assert.deepEqual(next.inventory, ['Revólver .38 raspado (6 balas)', 'Recado do Rio']);
  assert.deepEqual(next.world.party, ['mecanica']);
  assert.deepEqual(next.world.mural, { readings: {}, conclusion: null });
  assert.deepEqual(Object.keys(next.world.flags).sort(), ['cap2_fita', 'cap2_muro_capturado', 'cap2_recado']);
  assert.deepEqual([next.stats.hp, next.stats.maxHp, next.stats.sanity, next.stats.stamina], [20, 20, 100, 100]);
});

test('no capítulo 2 o irmão só assume se recebeu a ligação', () => {
  assert.equal(extraLifeTarget(state({ cap2_recado: true }), 'cap2_saida', 'Protagonista'), 'cap2_irmao');
  assert.equal(extraLifeTarget(state({ ligou_pro_irmao: true }), 'cap2_saida', 'Protagonista'), null);
  assert.equal(extraLifeTarget(state({ cap2_recado: true }), 'cap2_saida', 'Cacula'), null);
});

test('no capítulo 1 continua como antes', () => {
  assert.equal(extraLifeTarget(state({}), 'cap1_casa_dentro', 'Protagonista'), 'cap1_delegacia');
  assert.equal(extraLifeTarget(state({}), 'cap2_start', 'Protagonista'), 'cap1_delegacia');
});

test('quem estava junto na morte é capturado; quem ficou de fora vai com o irmão', () => {
  const com = (party: string[]) => {
    const s = state({ cap2_recado: true });
    return brotherSheet({ ...s, world: { ...s.world, party } });
  };
  const soMuro = com(['muro']);
  assert.deepEqual(soMuro.world.party, ['mecanica']);
  assert.equal(soMuro.world.flags['cap2_muro_capturado'], true);
  assert.equal(soMuro.world.flags['cap2_mecanica_capturada'], undefined);
  assert.deepEqual(com(['mecanica']).world.party, ['muro']);
  const dois = com(['muro', 'mecanica']);
  assert.deepEqual(dois.world.party, []);
  assert.equal(dois.world.flags['cap2_muro_capturado'] && dois.world.flags['cap2_mecanica_capturada'], true);
  // sozinho ninguém é capturado, e os dois aparecem com o irmão
  const sozinho = com([]);
  assert.deepEqual(sozinho.world.party, ['muro', 'mecanica']);
  assert.equal(sozinho.world.flags['cap2_muro_capturado'] ?? sozinho.world.flags['cap2_mecanica_capturada'], undefined);
});

test('no capítulo 1 a morte não captura ninguém', () => {
  const next = brotherSheet(state({}));
  assert.deepEqual(next.world.party, []);
  assert.equal(next.world.flags['cap2_muro_capturado'], undefined);
});

test('só o fim sem saída apaga a partida guardada', () => {
  assert.equal(isGameOver('cap2_fim'), true);
  assert.equal(isGameOver('cap2_noticia'), false);
});

test('amigo morto, perdido ou abandonado não volta com o irmão', () => {
  const sozinhoCom = (flags: Record<string, boolean>, companionHarm = {}) => {
    const s = state({ cap2_recado: true, ...flags });
    return brotherSheet({ ...s, world: { ...s.world, party: ['muro'], companionHarm } }).world.party;
  };
  assert.deepEqual(sozinhoCom({ perdeu_mecanica: true }), []);
  assert.deepEqual(sozinhoCom({ abandonou_mecanica: true }), []);
  assert.deepEqual(sozinhoCom({}, { mecanica: { hp: 20, sanity: 0 } }), []);
  assert.deepEqual(sozinhoCom({}, { mecanica: { hp: 5, sanity: 0 } }), ['mecanica']);
});

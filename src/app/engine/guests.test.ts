import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode } from '../types/game';
import {
  EngineState, applyEffects, buttonOptions, callableNpcs, chooseOption, createWorld, enterNode, moveGuests, normalizeWorld, refuseCall, resistsCall, sceneActions,
  presentNpcs, resolveDescription,
} from './story-engine';
import { applyReview, openGoals } from './scene-review';

const nodes = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8')).nodes as Record<string, StoryNode>;
const quarto = nodes['cap1_madrugada_quarto'];
const sala = nodes['cap1_madrugada_sala'];
const terminal = nodes['cap1_rodoviaria'];

const stateWith = (party: string[], set: string[] = []): EngineState => applyEffects({
  world: createWorld(), inventory: [], tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
}, { party, set });
const buttons = (s: EngineState, node = quarto) => buttonOptions(node, s).map(v => v.option.id);

test('quem é chamado fica presente sem entrar no grupo da viagem', () => {
  const before = stateWith(['mecanica']);
  const after = moveGuests(before, quarto, ['muro'], []);
  assert.deepEqual(callableNpcs(quarto, before.world), ['muro']);
  assert.deepEqual(presentNpcs(quarto, after.world), ['mecanica', 'muro']);
  assert.deepEqual(after.world.party, ['mecanica']);
  assert.deepEqual(before.world.guests, []);
  assert.deepEqual(buttons(after), ['S', 'M', 'U', 'Z']);
});

test('só vem quem a cena permite, e quem viaja junto não vira visita', () => {
  assert.deepEqual(moveGuests(stateWith(['mecanica']), quarto, ['mecanica', 'cambistas'], []).world.guests, []);
  assert.deepEqual(moveGuests(stateWith([]), terminal, ['muro'], []).world.guests, []);
});

test('a visita acompanha pela casa, some ao sair dela e pode ser mandada embora', () => {
  const called = moveGuests(stateWith(['mecanica']), quarto, ['muro'], []);
  const inSala = enterNode(called, sala);
  assert.deepEqual(inSala.world.guests, ['muro']);
  assert.doesNotMatch(resolveDescription(sala, inSala), /já foi deitar/);
  assert.deepEqual(enterNode(called, terminal).world.guests, []);
  assert.deepEqual(moveGuests(called, quarto, [], ['muro']).world.guests, []);
});

test('convidar quem veio põe no grupo e desfaz a recusa anterior', () => {
  const called = moveGuests(stateWith(['mecanica'], ['muro_ficou']), quarto, ['muro'], []);
  const { state, log } = chooseOption(called, quarto, quarto.options.find(o => o.id === 'U')!);
  assert.deepEqual(state.world.party, ['mecanica', 'muro']);
  assert.deepEqual(state.world.guests, []);
  assert.ok(!state.world.flags['muro_ficou']);
  assert.match(log.join(), /Não era pra eu ficar/);
  assert.ok(!buttons(state).includes('U'));
});

test('aceitar o convite na conversa vale o mesmo que o botão', () => {
  const called = moveGuests(stateWith(['mecanica']), quarto, ['muro'], []);
  assert.deepEqual(openGoals(quarto, called).map(g => g.id), ['muro_vem']);
  const { state } = applyReview(called, quarto, { goals: ['muro_vem'], remove: [], rewrite: {}, now: null });
  assert.deepEqual(state.world.party, ['mecanica', 'muro']);
  assert.deepEqual(openGoals(quarto, state), []);
});

test('com a Mecânica no quarto, some o botão de bater na porta dela', () => {
  assert.deepEqual(buttons(moveGuests(stateWith([], ['mecanica_reclamou_do_barulho']), quarto, ['muro', 'mecanica'], [])), ['S', 'U', 'V', 'Z']);
});

test('a Mecânica reclama no primeiro chamado e só sai se o jogador insistir', () => {
  const alone = stateWith(['muro']);
  assert.ok(resistsCall(sala, alone.world, 'mecanica'));
  assert.deepEqual(moveGuests(alone, sala, ['mecanica'], []).world.guests, []);
  assert.ok(!sceneActions(sala, alone).some(a => a.id === 'M'), 'bater na porta é chamar por ela');
  const annoyed = refuseCall(alone, sala, ['mecanica']);
  assert.deepEqual(buttons(annoyed, sala), ['Q', 'W', 'Z']);
  assert.deepEqual(moveGuests(annoyed, sala, ['mecanica'], []).world.guests, ['mecanica']);
  const { state } = chooseOption(annoyed, sala, sala.options.find(o => o.id === 'W')!);
  assert.deepEqual(state.world.guests, ['mecanica']);
  assert.deepEqual(buttons(state, sala), ['Q', 'V', 'Z']);
});

test('a visita vai no save, e save antigo carrega sem ela', () => {
  const called = moveGuests(stateWith([]), quarto, ['muro'], []);
  assert.deepEqual(normalizeWorld(JSON.parse(JSON.stringify(called.world))).guests, ['muro']);
  assert.deepEqual(normalizeWorld({ party: ['muro'] }).guests, []);
});

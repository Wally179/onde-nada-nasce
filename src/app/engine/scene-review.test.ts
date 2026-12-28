import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode } from '../types/game';
import { pendingOpening } from './npc-initiative';
import {
  EngineState, Verdict, applyEffects, buttonOptions, chooseOption, createWorld, normalizeWorld, presentNpcs, resolveDescription, sceneActions,
} from './story-engine';
import { SceneReview, applyReview, needsReview, openGoals } from './scene-review';

const nodes = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8')).nodes as Record<string, StoryNode>;
const terminal = nodes['cap1_rodoviaria'];
const posto = nodes['cap1_posto_gasolina'];
const nome = nodes['cap1_fuga_nome'];

const stateWith = (party: string[], set: string[] = []): EngineState => applyEffects({
  world: createWorld(), inventory: ['Carta da Tia Maria'], tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
}, { party, set });

const review = (over: Partial<SceneReview>): SceneReview => ({ goals: [], remove: [], rewrite: {}, now: null, ...over });
const TRIO = ['muro', 'mecanica'];
const ids = (node: StoryNode, s: EngineState) => buttonOptions(node, s).map(v => v.option.id);
const choose = (node: StoryNode, s: EngineState, id: string, verdict?: Verdict) =>
  chooseOption(s, node, node.options.find(o => o.id === id)!, verdict).state;

test('fila furada: some o botão de encarar a fila e aparece o de embarcar', () => {
  assert.ok(ids(terminal, stateWith(TRIO)).includes('E'));
  for (const tier of ['sucesso', 'preco'] as const) {
    const after = choose(terminal, stateWith(TRIO), 'B', tier);
    assert.deepEqual(ids(terminal, after), ['A', 'C', 'F'], tier);
    assert.match(resolveDescription(terminal, after), /passagem para Botucatu já está/);
  }
  assert.ok(ids(terminal, choose(terminal, stateWith(TRIO), 'B', 'falha')).includes('E'));
});

test('cambistas afastados saem da cena, do texto e não puxam conversa', () => {
  const after = choose(terminal, stateWith(TRIO), 'C', 'sucesso');
  assert.ok(presentNpcs(terminal, stateWith(TRIO).world).includes('cambistas'));
  assert.ok(!presentNpcs(terminal, after.world).includes('cambistas'));
  assert.doesNotMatch(resolveDescription(terminal, after), /cambista de pochete/);
  assert.equal(pendingOpening(terminal, after), null);
  // Sem cambista ainda há fila: a cena diz isso enquanto oferece furar ou encarar a fila
  assert.ok(['B', 'E'].every(id => ids(terminal, after).includes(id)));
  assert.match(resolveDescription(terminal, after), /fila da passagem não encurtou/);
  assert.doesNotMatch(resolveDescription(terminal, choose(terminal, after, 'B', 'sucesso')), /não encurtou/);
  assert.ok(presentNpcs(terminal, choose(terminal, stateWith(TRIO), 'C', 'falha').world).includes('cambistas'));
});

test('observar o vendedor por conta própria resolve a opção da Mecânica', () => {
  const lost = stateWith(TRIO, ['vendedor_se_perdeu']);
  assert.deepEqual(openGoals(posto, lost).map(g => g.id), ['explicou', 'observou', 'acordou']);
  const { state, nextId } = applyReview(lost, posto, review({ goals: ['observou'] }));
  assert.deepEqual(ids(posto, state), ['A', 'C', 'D']);
  assert.equal(nextId, null);
});

test('furar a fila por conta própria vale o mesmo que pedir para a Mecânica', () => {
  const { state } = applyReview(stateWith(TRIO), terminal, review({ goals: ['passagem'] }));
  assert.deepEqual(ids(terminal, state), ['A', 'C', 'F']);
});

test('objetivo que não está em aberto não muda nada', () => {
  const { state, log } = applyReview(stateWith([]), posto, review({ goals: ['observou', 'inventado'] }));
  assert.deepEqual(state.world.flags, {});
  assert.deepEqual(log, []);
});

test('trazer alguém de volta na fuga segue para a próxima cena', () => {
  const { nextId, state } = applyReview(stateWith(TRIO), nome, review({ goals: ['mecanica_voltou'], remove: ['A'] }));
  assert.equal(nextId, 'cap1_fuga_porta');
  assert.deepEqual(state.world.party, TRIO);
});

test('o Mestre tira e reescreve opções de qualquer cena, e a cena passa a contar como está agora', () => {
  const now = 'A TV do bar foi desligada.';
  const { state, log } = applyReview(stateWith(TRIO), terminal, review({ remove: ['C'], rewrite: { E: 'Voltar para a fila.' }, now }));
  assert.deepEqual(buttonOptions(terminal, state).map(v => v.option.text).slice(-1), ['Voltar para a fila.']);
  assert.deepEqual(ids(terminal, state), ['A', 'B', 'E']);
  assert.deepEqual(log, [now]);
  assert.match(resolveDescription(terminal, state), /TV do bar foi desligada/);
  assert.deepEqual(normalizeWorld(JSON.parse(JSON.stringify(state.world))).sceneEdits, state.world.sceneEdits);
});

test('o jogador nunca fica sem saída', () => {
  for (const node of Object.values(nodes)) {
    for (const party of [[], ['muro'], TRIO]) {
      const s = stateWith(party);
      const all = ids(node, s);
      const after = applyReview(s, node, review({ remove: all, goals: (node.goals ?? []).map(g => g.id) }));
      if (after.nextId || !all.length) continue;
      const left = buttonOptions(node, after.state).filter(v => !v.locked && !v.option.stay);
      const had = buttonOptions(node, s).some(v => !v.locked && !v.option.stay);
      assert.ok(left.length || !had, node.id);
    }
  }
});

test('na fuga só se reavalia quando há algo a conseguir', () => {
  assert.equal(needsReview(nodes['cap1_fuga_som'], stateWith(TRIO)), false);
  assert.equal(needsReview(nome, stateWith(TRIO)), true);
});

test('a mão que a Mecânica lembra é a dela, não a do Muro', () => {
  const call = (flag: string) => chooseOption(stateWith(TRIO, [flag]), nome, nome.options.find(o => o.id === 'A')!).log.join(' ');
  assert.match(call('segurou_a_mao_da_mecanica'), /A mão dela/);
  assert.doesNotMatch(call('segurou_a_mao_do_muro'), /A mão dela/);
});

test('quem desce da carroça de mãos dadas com a Mecânica não precisa pegar a mão dela de novo', () => {
  const descida = nodes['cap1_a_descida'];
  const held = choose(nodes['cap1_carroca'], stateWith(TRIO), 'D');
  assert.match(resolveDescription(descida, held), /mão da Mecânica já estava na sua/);
  const options = buttonOptions(descida, held).map(v => v.option.text);
  assert.ok(options.includes('Correr sem soltar a mão da Mecânica.'));
  assert.ok(!options.includes('Agarrar a mão da Mecânica e correr.'));
  assert.ok(options.includes('Agarrar a mão do Muro e correr.'));
  assert.ok(choose(descida, held, 'F').world.flags['segurou_a_mao_da_mecanica']);
  assert.ok(ids(descida, stateWith(TRIO)).includes('D') && !ids(descida, stateWith(TRIO)).includes('F'));
  assert.ok(!ids(descida, stateWith(['muro'], ['mecanica_deu_a_mao_na_carroca'])).includes('F'));
});

test('o vendedor que já se perdeu não recebe ninguém sorrindo', () => {
  for (const party of [[], TRIO]) {
    const lost = stateWith(party, ['vendedor_se_perdeu']);
    assert.equal(pendingOpening(posto, lost), null);
    assert.doesNotMatch(resolveDescription(posto, lost), /sorriso largo/);
  }
});

test('escrever o que um botão diz também vale, e o Mestre sabe quando muda de cena', () => {
  const actions = sceneActions(terminal, stateWith(TRIO));
  assert.deepEqual(actions.map(a => [a.id, a.leaves]), [['A', false], ['B', false], ['C', false], ['E', true], ['perguntar_de_botucatu', false]]);
});

test('o Mestre não tira a opção que libera a saída', () => {
  const house = nodes['cap1_casa_dentro'];
  const start = stateWith(TRIO);
  const { state } = applyReview(start, house, review({ remove: ['J'] }));
  assert.ok(ids(house, state).includes('J'));
  const exit = buttonOptions(house, choose(house, state, 'J')).find(v => v.option.id === 'Z');
  assert.equal(exit?.locked, false);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode } from '../types/game';
import { greetingOf, markOpened, npcSceneStates, pendingBreak, pendingOpening } from './npc-initiative';
import { EngineState, applyEffects, buttonOptions, chooseOption, createWorld, resolveDescription, sceneActions } from './story-engine';

const nodes = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8')).nodes as Record<string, StoryNode>;
const posto = nodes['cap1_posto_gasolina'];
const SELLER = 'vendedor_posto';

const stateWith = (party: string[] = []): EngineState => applyEffects({
  world: createWorld(), inventory: ['Carta da Tia Maria'], tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
}, { party });

const breakSeller = (state: EngineState) => chooseOption(state, posto, posto.options.find(o => o.id === posto.breaks![0].optionId)!);

test('o vendedor recebe com alegria e fala no plural só com quem viaja em grupo', () => {
  assert.match(greetingOf(posto, stateWith(['muro']))!.text, /Sejam bem-vindos.*vocês estão/);
  assert.doesNotMatch(greetingOf(posto, stateWith())!.text, /vocês|Sejam/);
});

test('o cambista pergunta o destino, no plural só com quem viaja em grupo', () => {
  const terminal = nodes['cap1_rodoviaria'];
  assert.match(greetingOf(terminal, stateWith(['mecanica']))!.text, /vocês tão indo pra onde/);
  assert.doesNotMatch(greetingOf(terminal, stateWith())!.text, /vocês|família/);
});

test('todos esperam o jogador: o texto convida, e o convite some depois da conversa', () => {
  for (const [id, npcId] of [['cap1_rodoviaria', 'cambistas'], ['cap1_onibus', 'dona_nair'], ['cap1_parada', 'balconista'], ['cap1_posto_gasolina', 'vendedor_posto']]) {
    const node = nodes[id];
    const before = stateWith();
    assert.equal(pendingOpening(node, before), null);
    assert.equal(greetingOf(node, before)!.npcId, npcId);
    assert.match(resolveDescription(node, before), /Converse com/);
    const { optionId } = pendingBreak(node, before.world, npcId)!;
    const { state: after } = chooseOption(before, node, node.options.find(o => o.id === optionId)!);
    assert.doesNotMatch(resolveDescription(node, after), /Converse com/);
  }
});

test('o que o cambista conta não tem botão, vale escrito e volta na descida da carroça', () => {
  const terminal = nodes['cap1_rodoviaria'];
  const before = stateWith(['muro', 'mecanica']);
  const asked = 'perguntar_de_botucatu';
  assert.ok(!buttonOptions(terminal, before).some(v => v.option.id === asked));
  assert.ok(sceneActions(terminal, before).some(a => a.id === asked && a.available));
  const { state: after } = chooseOption(before, terminal, terminal.options.find(o => o.id === asked)!);
  assert.match(resolveDescription(nodes['cap1_a_descida'], after), /o único que voltou/);
  assert.doesNotMatch(resolveDescription(nodes['cap1_a_descida'], before), /cambista/);
  // Quem ouviu o cambista já sabe que largar coisas ganha tempo na fuga
  const canThrow = (s: EngineState) => buttonOptions(nodes['cap1_fuga_mochila'], applyEffects(s, { addItem: ['300 Cruzeiros Reais'] })).some(v => v.option.id === 'A' && !v.locked);
  assert.ok(canThrow(after) && !canThrow(before));
});

test('ninguém repete a saudação na mesma cena', () => {
  const state = stateWith();
  assert.equal(greetingOf(posto, { ...state, world: markOpened(state.world, posto.id) }), null);
});

test('contar da carta quebra o vendedor de vez e muda como ele age', () => {
  const before = stateWith(['muro', 'mecanica']);
  assert.ok(npcSceneStates(posto, before.world, [SELLER])[SELLER].trigger);

  const { state: after, log, nextId } = breakSeller(before);

  assert.equal(nextId, null);
  assert.match(log.join(' '), /Tem nada lá/);
  assert.equal(pendingBreak(posto, after.world, SELLER), null);
  assert.equal(npcSceneStates(posto, after.world, [SELLER])[SELLER].trigger, null);
});

test('as ações sobre o vendedor perdido só aparecem depois que ele se perde', () => {
  const ids = (s: EngineState) => buttonOptions(posto, s).map(v => v.option.id);
  const before = stateWith(['muro', 'mecanica']);
  assert.deepEqual(ids(before), ['contar_da_carta', 'D']);
  assert.deepEqual(ids(breakSeller(before).state), ['A', 'B', 'C', 'D']);
});

test('quebrar o vendedor também vale escrevendo na ação livre', () => {
  assert.ok(sceneActions(posto, stateWith()).some(a => a.id === 'contar_da_carta' && a.available));
});

test('toda cena com iniciativa está completa: quem fala está presente e a opção grava a flag', () => {
  for (const node of Object.values(nodes)) {
    if (node.opener) {
      assert.ok(node.npcsPresentes.includes(node.opener.npcId), node.id);
      assert.equal(node.opener.lines[node.opener.lines.length - 1].when, undefined, `${node.id} sem fala garantida`);
    }
    for (const b of node.breaks ?? []) {
      assert.ok(node.npcsPresentes.includes(b.npcId), node.id);
      const option = node.options.find(o => o.id === b.optionId);
      assert.ok(option?.effects?.set?.includes(b.flag) && option.stay, `${node.id}:${b.optionId}`);
    }
  }
});

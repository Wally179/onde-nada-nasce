import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { StoryNode, StoryOption } from '../types/game';
import { forgetRoad, handOverChaseFlags } from './chase';
import { nextScene } from './chase-events';
import { needsPacking, packBackpack, packables } from './backpack';
import { EngineState, OptionSource, Verdict, applyEffects, buttonOptions, chooseOption, createWorld, enterNode, resolveDescription, visibleOptions } from './story-engine';

const data = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8'));
const nodes = data.nodes as Record<string, StoryNode>;
const places = data.places as Record<string, OptionSource>;

const START = 'cap1_republica_start';
const END = 'cap2_start';
const MAX_STEPS = 200;

const fresh = (): EngineState => ({
  world: createWorld(), inventory: ['Carta da Tia Maria', '300 Cruzeiros Reais'], tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
});
/** Sorteio repetível, para a mesma partida falhar sempre igual. */
const dice = (seed: number) => () => (seed = (seed * 48271) % 2147483647) / 2147483647;

/** Um dos desfechos que o dado ou o mini game da opção pode dar. */
function verdictFor(option: StoryOption & { minigame?: { results: object } }, random: () => number): Verdict | undefined {
  const results = Object.keys((option.check ?? option.minigame)?.results ?? {}) as Verdict[];
  return results[Math.floor(random() * results.length)];
}

type Walk = { path: string[]; state: EngineState };

function walk(startId: string, startState: EngineState, random: () => number): Walk {
  const path: string[] = [];
  let state = startState;
  let id: string | null = startId;
  let step = 0;
  const go = (from: EngineState, target: string) => {
    if (target === 'death') {
      state = { ...from, stats: { ...from.stats, hp: 0 } };
      return;
    }
    const packed = needsPacking(from, nodes[target] ?? null) ? packBackpack(from, packables(from)) : from;
    const scene = nextScene(packed, target, nodes);
    id = scene.nodeId;
    path.push(scene.nodeId);
    assert.ok(nodes[scene.nodeId], `cena ${scene.nodeId} existe`);
    state = enterNode(scene.state, nodes[scene.nodeId]);
  };
  go(state, startId);
  while (id !== END && state.stats.hp > 0) {
    assert.ok(step++ < MAX_STEPS, 'a partida termina: ' + path.join(' > '));
    const node: StoryNode = nodes[id!];
    assert.ok(resolveDescription(node, state).trim(), id!);
    const place = node.explore && places[node.explore];
    if (place && random() < 0.5) {
      const points = visibleOptions(place, state).filter(v => !v.locked);
      if (points.length) {
        const { option } = points[Math.floor(random() * points.length)];
        state = chooseOption(state, place, option, verdictFor(option, random)).state;
        continue;
      }
    }
    const open = buttonOptions(node, state).filter(v => !v.locked);
    assert.ok(open.length, `beco sem saída em ${id}: ${path.join(' > ')}`);
    assert.ok(buttonOptions(node, state).length <= 4, `botões demais em ${id}`);
    // às vezes o jogador escreve uma ação livre que vale por uma escolha sem botão
    const written = visibleOptions(node, state).filter(v => !v.locked);
    const pool = random() < 0.4 ? written : open;
    const { option } = pool[Math.floor(random() * pool.length)];
    const result = chooseOption(state, node, option, verdictFor(option, random));
    state = result.state;
    if (result.nextId) go(state, result.nextId);
  }
  return { path, state };
}

test('quem está com a Mecânica não é convidado a bater na porta dela', () => {
  for (const id of ['cap1_madrugada_quarto', 'cap1_madrugada_sala']) {
    const texts = (party: string[]) => buttonOptions(nodes[id], enterNode(applyEffects(fresh(), { party }), nodes[id])).map(v => ({ text: v.option.text, locked: v.locked }));
    for (const party of [['mecanica'], ['muro', 'mecanica']]) {
      assert.ok(!texts(party).some(o => /Bater na porta/.test(o.text)), id);
      assert.ok(texts(party).some(o => /Ir com a Mecânica/.test(o.text) && !o.locked), id);
    }
    assert.ok(texts([]).some(o => /Bater na porta/.test(o.text) && o.locked), id);
  }
});

test('em 600 partidas sorteadas, o capítulo nunca trava e passa pelas cenas do caminho', () => {
  const seen = new Set<string>();
  let finished = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const { path, state } = walk(START, fresh(), dice(seed * 7919));
    path.forEach(id => seen.add(id));
    if (state.stats.hp > 0) {
      finished++;
      for (const id of ['cap1_onibus', 'cap1_parada', 'cap1_posto_gasolina', 'cap1_carroca', 'cap1_casa_dentro']) assert.ok(path.includes(id), id);
    }
  }
  assert.ok(finished > 300, `chegaram ao fim: ${finished}`);
  const never = Object.keys(nodes).filter(id => !seen.has(id) && id !== 'cap1_delegacia' && !/^cap2_(?!start)/.test(id)); // o capítulo 2 tem o próprio teste (chapter-two)
  assert.deepEqual(never, [], 'cenas que ninguém alcança');
});

test('o Caçula também chega ao fim, mesmo depois de o irmão ter visto tudo', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const random = dice(seed * 104729);
    const { state } = walk(START, fresh(), random);
    const world = {
      ...state.world, party: [], guests: [], stash: [], companionHarm: {}, sceneEdits: {},
      flags: handOverChaseFlags(state.world.flags), usedOptions: forgetRoad(state.world.usedOptions),
    };
    const younger = walk('cap1_delegacia', { ...fresh(), world, inventory: ['Revólver .38 raspado (6 balas)'] }, random);
    assert.ok(younger.path.includes('cap1_carroca'));
  }
});

test('a porta da lanchonete é só um armário: abrir não custa nada, e só abre quem escutou', () => {
  const stop = nodes['cap1_parada'];
  const at = enterNode(fresh(), stop);
  const find = (s: EngineState, id: string) => buttonOptions(stop, s).find(v => v.option.id === id)?.option;
  assert.equal(find(at, 'P'), undefined);
  const heard = chooseOption(at, stop, find(at, 'L')!).state;
  const opened = chooseOption(heard, stop, find(heard, 'P')!);
  assert.deepEqual(opened.state.stats, at.stats);
  assert.match(opened.log.join(' '), /vassoura/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { StoryNode } from '../types/game';
import {
  applyEffects, checkCondition, chooseOption, compare, createWorld, enterNode, EngineState,
  normalizeWorld, presentNpcs, resolveDescription, resolveSetting, visibleOptions,
} from './story-engine';

const CARTA = 'Carta da Tia Maria';

function makeState(over: Partial<EngineState> = {}): EngineState {
  return {
    world: createWorld(),
    inventory: [CARTA],
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
    tokens: 3,
    ...over,
  };
}

function makeNode(over: Partial<StoryNode> = {}): StoryNode {
  return {
    id: 'sala', location: 'Sala', baseDescription: 'Base.', orelhaoVisivel: false,
    options: [], allowFourthOption: false, fourthOptionConstraints: '', npcsPresentes: [], ...over,
  };
}

test('compare entende operadores e trata número puro como >=', () => {
  assert.equal(compare(50, '>=50'), true);
  assert.equal(compare(49, '>=50'), false);
  assert.equal(compare(10, '<30'), true);
  assert.equal(compare(0, '==0'), true);
  assert.equal(compare(5, 5), true);
  assert.throws(() => compare(1, 'muito'));
});

test('condições de item: carta destruída esconde a opção de mostrar a carta', () => {
  const semCarta = makeState({ inventory: [] });
  assert.equal(checkCondition({ hasItem: CARTA }, makeState()), true);
  assert.equal(checkCondition({ hasItem: CARTA }, semCarta), false);
  assert.equal(checkCondition({ lacksItem: CARTA }, semCarta), true);
});

test('condições de flag, grupo, relação, stat e any', () => {
  let s = applyEffects(makeState(), { set: ['contou'], joinParty: ['muro'], rel: { muro: { confianca: 20 } } });
  assert.equal(checkCondition({ flag: 'contou', inParty: 'muro', partySize: '==1' }, s), true);
  assert.equal(checkCondition({ notFlag: 'contou' }, s), false);
  assert.equal(checkCondition({ rel: { muro: { confianca: '>=60' } } }, s), true);
  assert.equal(checkCondition({ rel: { mecanica: { confianca: '>=60' } } }, s), false);
  assert.equal(checkCondition({ stat: { sanity: '<50' } }, s), false);
  assert.equal(checkCondition({ any: [{ flag: 'nao_existe' }, { inParty: 'muro' }] }, s), true);
  s = applyEffects(s, { tokens: -3 });
  assert.equal(checkCondition({ tokens: '>=1' }, s), false);
});

test('applyEffects não altera o estado original e limita relações em 0..100', () => {
  const original = makeState();
  const s = applyEffects(original, {
    rel: { muro: { afeto: 500, tensao: -500 } }, addItem: ['Canivete suíço'], removeItem: [CARTA], sanity: -150,
  });
  assert.equal(original.world.relations['muro']!.afeto, 40);
  assert.deepEqual(original.inventory, [CARTA]);
  assert.equal(s.world.relations['muro']!.afeto, 100);
  assert.equal(s.world.relations['muro']!.tensao, 0);
  assert.deepEqual(s.inventory, ['Canivete suíço']);
  assert.equal(s.stats.sanity, 0);
});

test('party substitui, junta e remove sem duplicar', () => {
  let s = applyEffects(makeState(), { party: ['muro', 'mecanica'] });
  s = applyEffects(s, { joinParty: ['muro'], leaveParty: ['mecanica'] });
  assert.deepEqual(s.world.party, ['muro']);
});

test('resolveDescription usa a primeira variante replace e acrescenta as append', () => {
  const node = makeNode({
    variants: [
      { when: { lacksItem: CARTA }, text: 'Sem a carta.' },
      { when: { hasItem: CARTA }, text: 'Com a carta.' },
      { when: { inParty: 'muro' }, text: 'O Muro está aqui.', mode: 'append' },
    ],
  });
  assert.equal(resolveDescription(node, makeState()), 'Com a carta.');
  const s = applyEffects(makeState({ inventory: [] }), { joinParty: ['muro'] });
  assert.equal(resolveDescription(node, s), 'Sem a carta.\n\nO Muro está aqui.');
  assert.equal(resolveDescription(makeNode(), makeState()), 'Base.');
});

test('visibleOptions esconde, bloqueia com motivo e some com opções já usadas', () => {
  const node = makeNode({
    options: [
      { id: 'A', text: 'Mostrar a carta', requires: { hasItem: CARTA }, stay: true, effects: { set: ['mostrou'] } },
      { id: 'B', text: 'Vamos os três', requires: { rel: { muro: { confianca: '>=50' } } }, lockedHint: 'Ainda não.' },
      { id: 'C', text: 'Segredo', requires: { flag: 'nunca' } },
    ],
  });
  let s = makeState();
  assert.deepEqual(visibleOptions(node, s).map(v => [v.option.id, v.locked]), [['A', false], ['B', true]]);

  const choice = chooseOption(s, node, node.options[0]!);
  assert.equal(choice.nextId, null);
  s = choice.state;
  assert.equal(s.world.flags['mostrou'], true);
  assert.deepEqual(visibleOptions(node, s).map(v => v.option.id), ['B']);
});

test('chooseOption aplica o primeiro outcome que bate e pode trocar a próxima cena', () => {
  const node = makeNode({
    options: [{
      id: 'A', text: 'Ligar pra república', nextId: 'rodoviaria', effects: { tokens: -1 },
      outcomes: [
        { when: { rel: { muro: { tensao: '<40' } } }, effects: { joinParty: ['muro'] }, result: 'O Muro atende.' },
        { result: 'Ninguém atende.', nextId: 'vazio' },
      ],
    }],
  });
  const calmo = chooseOption(makeState(), node, node.options[0]!);
  assert.deepEqual(calmo.state.world.party, ['muro']);
  assert.deepEqual(calmo.log, ['O Muro atende.']);
  assert.equal(calmo.nextId, 'rodoviaria');
  assert.equal(calmo.state.tokens, 2);

  const bravo = chooseOption(applyEffects(makeState(), { rel: { muro: { tensao: 50 } } }), node, node.options[0]!);
  assert.deepEqual(bravo.state.world.party, []);
  assert.equal(bravo.nextId, 'vazio');
});

test('enterNode aplica onEnter só na primeira visita', () => {
  const node = makeNode({ onEnter: { sanity: -10 } });
  let s = enterNode(makeState(), node);
  s = enterNode(s, node);
  assert.equal(s.stats.sanity, 90);
  assert.deepEqual(s.world.visited, ['sala', 'sala']);
});

test('presentNpcs junta NPCs da cena com o grupo', () => {
  const s = applyEffects(makeState(), { party: ['muro', 'mecanica'] });
  assert.deepEqual(presentNpcs(makeNode({ npcsPresentes: ['cambistas', 'muro'] }), s.world), ['cambistas', 'muro', 'mecanica']);
});

test('normalizeWorld converte o companion de saves antigos em grupo', () => {
  assert.deepEqual(normalizeWorld(undefined, 'Muro').party, ['muro']);
  assert.equal(normalizeWorld({ flags: { x: true } }).relations['mecanica']!.confianca, 35);
});

test('prepend vem antes do texto e resolveSetting troca o lugar', () => {
  const node = makeNode({
    image: 'sala.webp',
    variants: [{ when: { flag: 'no_quarto' }, text: 'No quarto dela.', mode: 'prepend' }],
    settings: [{ when: { flag: 'no_quarto' }, location: 'Quarto da Mecânica', image: 'mecanica.webp' }],
  });
  const s = applyEffects(makeState(), { set: ['no_quarto'] });
  assert.equal(resolveDescription(node, s), 'No quarto dela.\n\nBase.');
  assert.deepEqual(resolveSetting(node, s), { location: 'Quarto da Mecânica', image: 'mecanica.webp', imageTenso: undefined, ambience: undefined, ambienceTenso: undefined, explore: undefined });
  assert.equal(resolveSetting(node, makeState()).location, 'Sala');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MURAL_CARDS, MURAL_CONCLUSIONS, MURAL_LINKS, MURAL_DEFAULT_CONCLUSION } from '../data/mural';
import {
  availableConclusions, confirmConclusion, linkFor, muralCards, muralLinks, setReading, unlink,
} from './mural';
import { EngineState, createWorld, normalizeWorld } from './story-engine';

function state(flags: string[] = []): EngineState {
  const world = createWorld();
  for (const f of flags) world.flags[f] = true;
  return {
    world,
    inventory: [],
    stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 3, charisma: 3 },
    tokens: 3,
  };
}

const all = () => state(MURAL_CARDS.map(c => `mural_${c.id}`));

test('o mural só mostra o que foi achado', () => {
  assert.deepEqual(muralCards(state()), []);
  assert.deepEqual(muralCards(state(['mural_fogo'])).map(c => c.id), ['fogo']);
});

test('duas cartas ligam em qualquer ordem; par sem relação não liga', () => {
  assert.equal(linkFor('fogo', 'rachar')?.id, linkFor('rachar', 'fogo')?.id);
  assert.equal(linkFor('fogo', 'lisa'), undefined);
});

test('a leitura escolhida fica ligada e pode ser trocada ou desfeita', () => {
  const link = MURAL_LINKS[0];
  let s = setReading(all(), link.id, link.readings[0].id);
  assert.equal(muralLinks(s)[0].reading.id, link.readings[0].id);
  s = setReading(s, link.id, link.readings[1].id);
  assert.equal(muralLinks(s).length, 1);
  assert.equal(muralLinks(s)[0].reading.id, link.readings[1].id);
  assert.equal(muralLinks(unlink(s, link.id)).length, 0);
});

test('não liga carta que ainda não foi achada nem leitura que não existe', () => {
  const link = MURAL_LINKS[0];
  assert.equal(muralLinks(setReading(state(), link.id, link.readings[0].id)).length, 0);
  assert.equal(muralLinks(setReading(all(), link.id, 'nada_disso')).length, 0);
});

test('quem não ligou nada sai com a conclusão padrão', () => {
  assert.deepEqual(availableConclusions(all()).map(c => c.id), [MURAL_DEFAULT_CONCLUSION]);
});

test('as conclusões vêm das leituras escolhidas, certas ou erradas', () => {
  const s = setReading(all(), 'protege', 'protege_me');
  assert.deepEqual(availableConclusions(s).map(c => c.id), ['entrar']);
});

test('confirmada, a conclusão vale: grava o fato e o mural não muda mais', () => {
  let s = setReading(all(), 'protege', 'protege_me');
  s = confirmConclusion(s, 'entrar');
  assert.equal(s.world.mural.conclusion, 'entrar');
  assert.equal(s.world.flags['mural_conclusao_entrar'], true);
  assert.equal(muralLinks(unlink(s, 'protege')).length, 1);
  assert.equal(confirmConclusion(s, 'inimigo').world.mural.conclusion, 'entrar');
});

test('não confirma conclusão que as ligações não sustentam', () => {
  assert.equal(confirmConclusion(all(), 'entrar').world.mural.conclusion, null);
});

test('o mural sobrevive ao save; save antigo começa vazio', () => {
  const s = setReading(all(), 'protege', 'protege_me');
  assert.deepEqual(normalizeWorld(JSON.parse(JSON.stringify(s.world))).mural, s.world.mural);
  assert.deepEqual(normalizeWorld({}).mural, { readings: {}, conclusion: null });
});

test('toda ligação e conclusão do mural aponta para algo que existe', () => {
  const cards = new Set(MURAL_CARDS.map(c => c.id));
  const conclusions = new Set(MURAL_CONCLUSIONS.map(c => c.id));
  assert.ok(conclusions.has(MURAL_DEFAULT_CONCLUSION));
  for (const link of MURAL_LINKS) {
    for (const id of link.cards) assert.ok(cards.has(id), id);
    for (const r of link.readings) if (r.leads) assert.ok(conclusions.has(r.leads), r.leads);
  }
});

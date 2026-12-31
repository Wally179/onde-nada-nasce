import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CHAPTER_ONE_MOMENTS, CHAPTER_TWO_MOMENTS } from '../data/chapter-summary';
import { chapterEndingAt, chapterSummary } from './chapter-summary';
import { EngineState, OptionSource, applyEffects, buttonOptions, createWorld, resolveDescription, sceneActions, suggestedAction } from './story-engine';
import { StoryNode } from '../types/game';

const raw = readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8');
const data = JSON.parse(raw);
const places = data.places as Record<string, OptionSource>;
const nodes = data.nodes as Record<string, StoryNode>;

const stateWith = (party: string[], set: string[] = [], inventory: string[] = []): EngineState => applyEffects({
  world: createWorld(), inventory, tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 4, charisma: 3 },
}, { party, set });
const ids = (id: string, s: EngineState) => buttonOptions(nodes[id], s).map(v => v.option.id);

test('todo momento do resumo depende de um fato que a história grava', () => {
  const written = new Set([...raw.matchAll(/"set": (\[[^\]]*\])/g)].flatMap(m => JSON.parse(m[1]) as string[]));
  const flags = [...JSON.stringify([...CHAPTER_ONE_MOMENTS, ...CHAPTER_TWO_MOMENTS]).matchAll(/"flag":"([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(flags.filter(f => !written.has(f)), []);
});

test('o resumo separa o vivido do que ficou para trás', () => {
  const s = stateWith(['muro'], ['ganhou_no_truco', 'abriu_a_porta', 'mecanica_morreu']);
  const summary = chapterSummary({ ...s, world: { ...s.world, usedOptions: ['lugar_onibus:janela', 'cap1_onibus:A'] } }, places);
  assert.equal(summary.moments.done, 2);
  assert.equal(summary.examined, 1);
  assert.equal(summary.hints.length, 3);
  assert.deepEqual(summary.companions.map(c => c.fate), ['Chegou com você.', 'Ficou na casa da tocha.']);
});

test('o Caçula não leva a noite da república nem os companheiros do irmão', () => {
  const s = stateWith([], ['ganhou_no_truco']);
  const summary = chapterSummary({ ...s, world: { ...s.world, visited: ['cap1_delegacia'] } }, places);
  assert.deepEqual(summary.companions, []);
  assert.deepEqual(summary.lived, []);
  assert.ok(summary.hints.every(h => !/ônibus|Nair|lanchonete/.test(h)));
});

test('quem jogou truco com o Muro tem com que falar quando o som acaba', () => {
  assert.ok(ids('cap1_fuga_som', stateWith(['muro', 'mecanica'], ['perdeu_no_truco'])).includes('S'));
  assert.ok(!ids('cap1_fuga_som', stateWith(['muro', 'mecanica'])).includes('S'));
  assert.ok(!ids('cap1_fuga_som', stateWith([], ['perdeu_no_truco'])).includes('S'));
});

test('os fósforos valem contra a sombra', () => {
  assert.ok(ids('cap1_fuga_sombra', stateWith([], [], ['Caixa de fósforos'])).includes('F'));
  assert.ok(!ids('cap1_fuga_sombra', stateWith([])).includes('F'));
});

test('a contagem do Muro volta na hora dos passos', () => {
  assert.match(resolveDescription(nodes['cap1_fuga_passos'], stateWith(['muro', 'mecanica'], ['muro_contou_a_gente'])), /E se der quatro/);
});

test('o riso do sofá só volta na fuga se a Mecânica estava lá', () => {
  const only = (flags: string[]) => resolveDescription(nodes['cap1_fuga_queda_mecanica'], stateWith(['mecanica'], flags));
  assert.match(only(['ganhou_no_riso', 'mecanica_riu_no_sofa']), /riso do sofá/);
  assert.doesNotMatch(only(['ganhou_no_riso']), /riso do sofá/);
});

test('levar os dois juntos é segredo: sem botão e sem sugestão, mas vale para quem escreve', () => {
  for (const [id, secrets] of [['cap1_republica_start', ['E', 'F']], ['cap1_dialogo_mecanica', ['C', 'E']], ['cap1_dialogo_muro', ['C', 'E']]] as const) {
    const s = stateWith([], [], ['Carta da Tia Maria']);
    const texts = secrets.map(o => nodes[id].options.find(x => x.id === o)!.text);
    assert.ok(!buttonOptions(nodes[id], s).some(v => texts.includes(v.option.text)), id);
    assert.ok(!texts.includes(suggestedAction(nodes[id], s) ?? ''), id);
    const written = sceneActions(nodes[id], s).filter(a => a.secret && a.available).map(a => a.id);
    assert.deepEqual(written, [...secrets], id);
  }
});

test('o resumo não conta nem insinua o que é segredo', () => {
  const without = chapterSummary(stateWith(['muro']), places);
  const found = chapterSummary(stateWith(['muro'], ['ganhou_no_riso']), places);
  assert.equal(found.moments.total, without.moments.total + 1);
  assert.ok(without.hints.every(h => h && !/baseado|sofá/i.test(h)));
  assert.deepEqual(without.companions.map(c => c.id), ['muro']);
});

test('o resumo do capítulo 2 conta só o que é dele, e não insinua levar os dois', () => {
  const s = stateWith(['muro'], ['cap2_jantou', 'abriu_a_porta', 'cap2_mecanica_capturada']);
  const summary = chapterSummary({ ...s, world: { ...s.world, usedOptions: ['lugar_onibus:janela', 'lugar_arquivo:radio'] } }, places, 2);
  assert.deepEqual(summary.lived, ['Fez um macarrão em casa.']);
  assert.equal(summary.examined, 1);
  assert.deepEqual(summary.companions, [{ id: 'muro', fate: 'Está com você.' }, { id: 'mecanica', fate: 'Não voltou do sobrado.' }]);
  assert.equal(chapterEndingAt('cap2_start'), 1);
  assert.equal(chapterEndingAt('cap2_noticia'), 2);
  assert.equal(chapterEndingAt('cap2_casa'), null);
});

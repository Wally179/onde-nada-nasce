import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { COMPANIONS } from '../data/companions';
import { findItem } from '../data/items';
import { npcProfiles } from '../data/npcProfiles';
import { belongingsOf, describeBelongings, profileForMaster, vitalsOf } from './companion';
import { EngineState, createWorld } from './story-engine';

const state = (world: Partial<EngineState['world']> = {}): EngineState => ({
  world: { ...createWorld(), ...world }, inventory: [], tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 2, agility: 3, intelligence: 5, charisma: 3 },
});
const names = (s: EngineState, id: string) => belongingsOf(s, id).map(i => i.name);

/** Todos os ids que alguma cena põe no grupo (`party` e `joinParty`). */
function recruits(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(recruits);
  if (!value || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([k, v]) => ((k === 'party' || k === 'joinParty') && Array.isArray(v) ? (v as string[]) : recruits(v)));
}

test('todo personagem que pode entrar no grupo tem ficha, passado e mochila', () => {
  const story = JSON.parse(readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8'));
  const ids = [...new Set(recruits(story))];
  assert.ok(ids.length >= 2);
  for (const id of ids) {
    assert.ok(npcProfiles[id], id);
    assert.ok(COMPANIONS[id]?.before.length && COMPANIONS[id].items.length, id);
  }
});

test('o passado não fala com o jogador, que pode ser o Caçula', () => {
  for (const [id, c] of Object.entries(COMPANIONS)) {
    const texts = [c.manner, c.fear, ...c.before, ...c.items.flatMap(i => [i.description, i.examine])];
    for (const t of texts) assert.doesNotMatch(t, /(^|[^\p{L}])(você|vocês|seu irmão)([^\p{L}]|$)/iu, id);
  }
});

test('o que é do companheiro não se confunde com um item do jogador', () => {
  for (const c of Object.values(COMPANIONS)) for (const i of c.items) assert.equal(findItem(i.name), undefined, i.name);
});

test('o Muro só tem mala se saiu de casa com tempo de arrumar', () => {
  assert.ok(names(state(), 'muro').includes('Quatro regatas'));
  assert.ok(!names(state({ flags: { muro_veio_atras: true } }), 'muro').includes('Quatro regatas'));
  assert.ok(names(state({ flags: { muro_veio_atras: true } }), 'muro').includes('Jaqueta'));
});

test('sozinha com o jogador, a Mecânica perde o isqueiro na descida', () => {
  const visited = ['cap1_a_descida'];
  assert.ok(names(state({ party: ['mecanica'] }), 'mecanica').includes('Isqueiro'));
  assert.ok(!names(state({ party: ['mecanica'], visited }), 'mecanica').includes('Isqueiro'));
  assert.ok(names(state({ party: ['mecanica', 'muro'], visited }), 'mecanica').includes('Isqueiro'));
});

test('vida, sanidade e fôlego descontam o que já foi perdido', () => {
  const hurt = state({ companionHarm: { muro: { hp: 12, sanity: 30, stamina: 20 } } });
  assert.deepEqual(vitalsOf(hurt, 'muro'), { hp: 18, maxHp: 30, sanity: 70, stamina: 80 });
  assert.deepEqual(vitalsOf(state({ companionHarm: { muro: { hp: 99, sanity: 999 } } }), 'muro').hp, 0);
});

test('o Mestre sabe o que cada um leva e lê o mesmo passado que o jogador', () => {
  assert.deepEqual(describeBelongings(state(), id => id), []);
  assert.match(describeBelongings(state({ party: ['mecanica'] }), id => id)[0], /^mecanica leva .*Caderno de listas/);
  assert.equal(profileForMaster('mecanica')?.passado, COMPANIONS['mecanica'].before.join(' '));
  assert.equal(profileForMaster('cambistas'), npcProfiles['cambistas']);
  assert.equal(profileForMaster('ninguem'), null);
});

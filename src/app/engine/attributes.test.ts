import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ATTRIBUTE_TOTAL, Attributes, MAX_ATTRIBUTE, PLAYER_ATTRIBUTES, withCurrentAttributes } from './attributes';
import { npcProfiles } from '../data/npcProfiles';

const values = ({ strength, agility, intelligence, charisma }: Attributes) => [strength, agility, intelligence, charisma];

test('quem rola o dado soma o mesmo total e tem um ponto forte e um fraco', () => {
  const rollers: Record<string, Attributes> = { ...PLAYER_ATTRIBUTES, muro: npcProfiles['muro'].atributos, mecanica: npcProfiles['mecanica'].atributos };
  for (const [name, attributes] of Object.entries(rollers)) {
    const v = values(attributes);
    assert.equal(v.reduce((a, b) => a + b), ATTRIBUTE_TOTAL, name);
    assert.equal(Math.max(...v), MAX_ATTRIBUTE, name);
    assert.ok(Math.min(...v) <= 2, name);
  }
});

test('ninguém passa da escala', () => {
  for (const [id, p] of Object.entries(npcProfiles)) assert.ok(values(p.atributos).every(v => v >= 1 && v <= MAX_ATTRIBUTE), id);
});

test('save antigo ganha os atributos novos e mantém vida, sanidade e fôlego', () => {
  const old = { hp: 12, maxHp: 35, sanity: 44, stamina: 60, strength: 3, agility: 3, intelligence: 10, charisma: 3 };
  assert.deepEqual(withCurrentAttributes(old, 'Protagonista'), { ...old, ...PLAYER_ATTRIBUTES.Protagonista });
  assert.deepEqual(withCurrentAttributes(old, 'Cacula'), { ...old, ...PLAYER_ATTRIBUTES.Cacula });
});

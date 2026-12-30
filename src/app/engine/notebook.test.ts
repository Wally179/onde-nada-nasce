import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NOTEBOOK_ENTRIES, NOTEBOOK_GOALS } from '../data/notebook';
import { currentGoal, notebookEntries } from './notebook';
import { EngineState, createWorld } from './story-engine';

const json = readFileSync(join(process.cwd(), 'src/app/data/storyData.json'), 'utf-8');
const nodes = JSON.parse(json).nodes as Record<string, unknown>;

const stateWith = (visited: string[], flags: string[] = [], inventory = ['Carta da Tia Maria']): EngineState => ({
  world: { ...createWorld(), visited, flags: Object.fromEntries(flags.map(f => [f, true])) }, inventory, tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 3, agility: 3, intelligence: 3, charisma: 3 },
});

test('o caderno só tem o que o jogador ouviu', () => {
  assert.deepEqual(notebookEntries(stateWith([])).map(e => e.who), ['Tia Maria']);
  assert.deepEqual(notebookEntries(stateWith([], ['nair_euforica'], [])).map(e => e.who), ['Dona Nair']);
});

test('o objetivo acompanha a viagem, e o do Caçula não herda o caminho do irmão', () => {
  assert.match(currentGoal(stateWith(['cap1_republica_start'])), /carta/);
  assert.match(currentGoal(stateWith(['cap1_rodoviaria', 'cap1_onibus', 'cap1_parada'])), /fim da linha/);
  const younger = ['cap1_rodoviaria', 'cap1_posto_gasolina', 'cap1_a_descida', 'cap1_delegacia'];
  assert.match(currentGoal(stateWith(younger)), /meu irmão/);
  assert.match(currentGoal(stateWith([...younger, 'cap1_posto_gasolina'])), /me leve/);
});

test('toda anotação e todo objetivo apontam para fatos e cenas que existem', () => {
  for (const { when } of [...NOTEBOOK_ENTRIES, ...NOTEBOOK_GOALS]) {
    if (typeof when.flag === 'string') assert.ok(json.includes(`"${when.flag}"`), when.flag);
    if (typeof when.visited === 'string') assert.ok(nodes[when.visited], when.visited);
  }
});

test('o capítulo 2 tem objetivo próprio, e o do Caçula é saber do irmão', () => {
  const road = ['cap1_casa_da_tocha', 'cap2_start'];
  assert.match(currentGoal(stateWith(road)), /tia Maria/);
  assert.match(currentGoal(stateWith([...road, 'cap2_onibus'])), /atrás da caixa/);
  assert.match(currentGoal(stateWith([...road, 'cap2_onibus', 'cap2_rio'])), /sem ser visto/);
  assert.match(currentGoal(stateWith([...road, 'cap2_onibus', 'cap2_rio', 'cap2_irmao'])), /meu irmão/);
});

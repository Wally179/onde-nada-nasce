import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addFound, canImprovise, foundItemDef, leaveKeysBehind, spendKey } from './found-items';
import { itemDefFor } from '../data/items';
import { useItem } from './backpack';
import { EngineState, createWorld, normalizeWorld } from './story-engine';
import type { StoryNode } from '../types/game';

const makeState = (inventory: string[] = [], stats = {}): EngineState => ({
  world: createWorld(), inventory, tokens: 3,
  stats: { hp: 10, maxHp: 20, sanity: 50, stamina: 50, strength: 3, agility: 3, intelligence: 5, charisma: 3, ...stats },
});
const node = (id: string, location: string) => ({ id, location }) as unknown as StoryNode;
const nodes = { sala: node('sala', 'Sala da República'), quarto: node('quarto', 'Quarto da Mecânica'), rua: node('rua', 'Terminal Rodoviário Tietê') };

test('cada tipo de consumível recupera a sua barra, com o valor do jogo', () => {
  const use = (effect: 'folego' | 'vida' | 'sanidade') =>
    useItem(addFound(makeState(), 'Coisa', { kind: 'consumivel', effect, useText: 'Bom.' }, 'sala'), 'Coisa')!;
  assert.equal(use('folego').state.stats.stamina, 65);
  assert.equal(use('vida').state.stats.hp, 14);
  assert.equal(use('sanidade').state.stats.sanity, 56);
  assert.deepEqual([use('vida').text, use('vida').state.inventory], ['Bom.', []]);
});

test('o pão de um save antigo também se come', () => {
  const bread = 'Pão embrulhado num guardanapo';
  assert.equal(itemDefFor(bread).category, 'consumivel');
  assert.equal(useItem(makeState([bread]), bread)!.state.stats.stamina, 65);
  assert.equal(useItem(makeState([bread], { stamina: 100 }), bread)!.state.inventory.length, 1);
});

test('a chave de latão continua sem uso; a da dispensa diz o que abre', () => {
  assert.equal(foundItemDef('Chave de latão').category, 'pessoal');
  assert.equal(spendKey(makeState(['Chave de latão']), 'Chave de latão'), null);
  assert.match(foundItemDef('Chaves da dispensa').examine, /dispensa/);
});

test('chave usada sai da mochila e o mundo lembra do que abriu', () => {
  const s = addFound(makeState(), 'Chave pequena', { kind: 'chave', opens: 'armário da cozinha' }, 'sala');
  const used = spendKey(s, 'Chave pequena')!;
  assert.deepEqual(used.inventory, []);
  assert.equal(used.world.flags['abriu_armario_da_cozinha'], true);
});

test('chave anda pela casa, mas não sai dela', () => {
  const s = addFound(makeState(['Chave de latão', 'Chaves da dispensa']), 'Chave pequena', { kind: 'chave', opens: 'armário' }, 'sala');
  assert.deepEqual(leaveKeysBehind(s, nodes.quarto, nodes).left, []);
  const out = leaveKeysBehind(s, nodes.rua, nodes);
  assert.deepEqual(out.left, ['Chaves da dispensa', 'Chave pequena']);
  assert.deepEqual(out.state.inventory, ['Chave de latão']);
});

test('dois achados por cena e três consumíveis na mochila', () => {
  const food = { kind: 'consumivel', effect: 'folego' } as const;
  const one = addFound(makeState(), 'Pão', food, 'sala');
  assert.equal(canImprovise(one, 'sala'), true);
  const two = addFound(one, 'Maçã', food, 'sala');
  assert.equal(canImprovise(two, 'sala'), false);
  assert.equal(canImprovise({ ...two, inventory: [] }, 'sala'), false);
  assert.equal(canImprovise(two, 'quarto'), true);
  assert.equal(canImprovise(addFound(two, 'Bolo', food, 'quarto'), 'quarto'), false);
});

test('saves antigos abrem sem achados registrados', () => {
  assert.deepEqual(normalizeWorld({ flags: {} }).foundItems, {});
});

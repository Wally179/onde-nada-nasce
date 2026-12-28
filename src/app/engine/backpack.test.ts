import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BACKPACK_SLOTS, describeUse, fillBackpack, giveItem, needsPacking, packBackpack, packables, spaceUsed, togglePacked, useItem } from './backpack';
import { EngineState, applyEffects, createWorld, normalizeWorld } from './story-engine';
import type { StoryNode } from '../types/game';

const KNIFE = 'Canivete suíço';
const HOODIE = 'Moletom do Muro';
const RECORDER = 'Gravador com a fita dos três';
const PHOTO = 'Foto dos três';
const CANDY = 'Balas de café';

const makeState = (stash: string[], inventory = ['Carta da Tia Maria'], stamina = 100): EngineState => ({
  world: { ...createWorld(), stash }, inventory, tokens: 3,
  stats: { hp: 20, maxHp: 20, sanity: 100, stamina, strength: 3, agility: 3, intelligence: 10, charisma: 3 },
});

test('separar um item não põe na mochila nem repete o que já está com o jogador', () => {
  const s = applyEffects(makeState([], [KNIFE]), { stash: [KNIFE, PHOTO] });
  assert.deepEqual(s.world.stash, [PHOTO]);
  assert.deepEqual(s.inventory, [KNIFE]);
  assert.deepEqual(packables(s), [KNIFE, PHOTO]);
});

test('o que não cabe não entra', () => {
  const chosen = fillBackpack([HOODIE, RECORDER, KNIFE]);
  assert.equal(spaceUsed(chosen), BACKPACK_SLOTS);
  assert.equal(togglePacked(chosen, PHOTO), chosen);
  assert.deepEqual(togglePacked(chosen, KNIFE), [HOODIE, RECORDER]);
});

test('fechar a mochila leva o escolhido, deixa o resto em casa e não mexe no bolso', () => {
  const s = packBackpack(makeState([PHOTO, HOODIE], ['Carta da Tia Maria', KNIFE]), [PHOTO, 'Revólver .38 raspado (6 balas)']);
  assert.deepEqual(s.inventory, ['Carta da Tia Maria', PHOTO]);
  assert.deepEqual(s.world.stash, []);
});

test('só arruma a mochila ao sair de casa com algo separado', () => {
  const out = { packBefore: true } as StoryNode;
  assert.equal(needsPacking(makeState([PHOTO]), out), true);
  assert.equal(needsPacking(makeState([]), out), false);
  assert.equal(needsPacking(makeState([PHOTO]), {} as StoryNode), false);
});

test('usar um item gasta o item; sem precisar, ele fica guardado', () => {
  const tired = useItem(makeState([], [CANDY], 50), CANDY)!;
  assert.equal(tired.state.stats.stamina, 75);
  assert.deepEqual(tired.state.inventory, []);
  assert.deepEqual(useItem(makeState([], [CANDY]), CANDY)!.state.inventory, [CANDY]);
  assert.equal(useItem(makeState([], [KNIFE]), KNIFE), null);
  assert.equal(useItem(makeState([], []), CANDY), null);
});

test('saves antigos abrem sem nada separado', () => {
  assert.deepEqual(normalizeWorld({ flags: {} }).stash, []);
});

test('dar um item cura quem viaja junto, gasta o item e não mexe no jogador', () => {
  const hurt = (inventory: string[], hp: number): EngineState => {
    const s = applyEffects(makeState([], inventory), { party: ['muro'] });
    return { ...s, world: { ...s.world, companionHarm: { muro: { hp, sanity: 0, stamina: 40 } } } };
  };
  const treated = giveItem(hurt(['Mertiolate'], 10), 'Mertiolate', 'muro')!;
  assert.equal(treated.state.world.companionHarm['muro'].hp, 2);
  assert.deepEqual(treated.state.inventory, []);
  assert.equal(giveItem(hurt([CANDY], 0), CANDY, 'muro')!.state.world.companionHarm['muro'].stamina, 15);

  assert.deepEqual(giveItem(hurt(['Mertiolate'], 0), 'Mertiolate', 'muro')!.state.inventory, ['Mertiolate'], 'sem machucado, fica guardado');
  assert.equal(giveItem(hurt(['Mertiolate'], 30), 'Mertiolate', 'muro'), null, 'morrendo, só o socorro da cena');
  assert.equal(giveItem(hurt(['Mertiolate'], 10), 'Mertiolate', 'mecanica'), null, 'não está no grupo');
});

test('a mochila diz o que o item faz', () => {
  assert.equal(describeUse({ sanity: 12, stamina: -15 }), '+12 de Sanidade, −15 de Fôlego');
});

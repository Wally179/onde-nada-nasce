import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REROLL_STAMINA, RollRequest, blankFaces, canReroll, judge, randomSeed, riskLabel, rollDie, rollFromSeed } from './dice';

const request = (over: Partial<RollRequest> = {}): RollRequest => ({ stat: 'agility', bonus: 3, dc: 12, sanity: 100, ...over });

test('a sanidade apaga as faces mais baixas', () => {
  assert.deepEqual([100, 61, 60, 31, 30, 0].map(blankFaces), [1, 1, 2, 2, 4, 4]);
});

test('alcançar a dificuldade consegue; faltar até 4 cobra um preço; faltar mais falha', () => {
  assert.equal(judge(9, request()).tier, 'sucesso');
  assert.equal(judge(8, request()).tier, 'preco');
  assert.equal(judge(5, request()).tier, 'preco');
  assert.equal(judge(4, request()).tier, 'falha');
});

test('o 20 sempre consegue', () => {
  assert.equal(judge(20, request({ bonus: 1, dc: 30 })).tier, 'sucesso');
});

test('face apagada vence qualquer bônus', () => {
  assert.equal(judge(1, request({ bonus: 19 })).tier, 'apagado');
  assert.equal(judge(4, request({ bonus: 19, sanity: 30 })).tier, 'apagado');
  assert.equal(judge(4, request({ bonus: 19, sanity: 100 })).tier, 'sucesso');
});

test('só dá para insistir com fôlego, e nunca depois de um número apagado', () => {
  assert.equal(canReroll(judge(4, request()), REROLL_STAMINA), true);
  assert.equal(canReroll(judge(8, request()), REROLL_STAMINA), true);
  assert.equal(canReroll(judge(4, request()), REROLL_STAMINA - 1), false);
  assert.equal(canReroll(judge(1, request()), 100), false);
  assert.equal(canReroll(judge(15, request()), 100), false);
});

test('o dado vai de 1 a 20', () => {
  assert.equal(rollDie(() => 0), 1);
  assert.equal(rollDie(() => 0.9999), 20);
  assert.throws(() => judge(0, request()));
  assert.throws(() => judge(21, request()));
});

test('a dificuldade vira palavra', () => {
  assert.deepEqual([12, 16, 20].map(riskLabel), ['arriscado', 'difícil', 'desesperador']);
});

test('a mesma semente dá o mesmo dado, e a sequência cobre as vinte faces', () => {
  assert.deepEqual(rollFromSeed(1994), rollFromSeed(1994));
  const faces = new Set<number>();
  for (let i = 0, seed = randomSeed(); i < 2000; i++) {
    const roll = rollFromSeed(seed);
    faces.add(roll.die);
    seed = roll.seed;
  }
  assert.equal(faces.size, 20);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BAFO_CARDS, BAFO_IDEAL_POWER, BAFO_START, BafoState, aimAt, cardsLeft, hitOf, missLine, powerAt, romarioAtStake, slap, voidChance } from './bafo';

test('em cheio vira tudo, perto vira só a de cima, longe não vira nada', () => {
  assert.equal(hitOf(BAFO_IDEAL_POWER, 0, 3), 'todas');
  assert.equal(hitOf(BAFO_IDEAL_POWER + 0.14, 0.2, 3), 'uma');
  assert.equal(hitOf(0.1, 0, 3), 'nenhuma');
  assert.equal(hitOf(BAFO_IDEAL_POWER, 0.9, 3), 'nenhuma');
});

test('mais agilidade perdoa mais', () => {
  assert.equal(hitOf(BAFO_IDEAL_POWER + 0.08, 0, 3), 'uma');
  assert.equal(hitOf(BAFO_IDEAL_POWER + 0.08, 0, 8), 'todas');
});

test('a mão balança e a força sobe e desce sem sair dos limites', () => {
  for (let ms = 0; ms < 5000; ms += 37) {
    assert.ok(Math.abs(aimAt(ms, 0)) <= 1);
    const power = powerAt(ms, 2);
    assert.ok(power >= 0 && power <= 1, String(power));
  }
  assert.equal(powerAt(0, 0), 0);
});

const play = (hits: ('todas' | 'uma' | 'nenhuma')[], from: BafoState = BAFO_START) => hits.reduce((state, hit) => slap(state, hit), from);

test('cada tapa que pega leva a de cima, em cheio leva duas, e o Romário fica por último', () => {
  assert.equal(BAFO_CARDS, 5);
  assert.deepEqual(play(['uma']).mine, [4]);
  assert.deepEqual(play(['todas']).mine, [4, 3]);
  assert.equal(play(['todas']).end, null);
  const all = play(['todas', 'todas', 'uma']);
  assert.deepEqual(all.mine, [4, 3, 2, 1, 0]);
  assert.equal(all.end, 'venceu');
  assert.equal(slap(all, 'uma'), all);
});

test('a partida dura no mínimo três tapas', () => {
  assert.equal(play(['todas', 'todas']).end, null);
});

test('o menino leva uma a cada segundo erro seu', () => {
  assert.deepEqual(play(['nenhuma']).his, []);
  assert.deepEqual(play(['nenhuma', 'nenhuma']).his, [4]);
  const lost = play(Array(10).fill('nenhuma'));
  assert.equal(lost.end, 'perdeu');
  assert.equal(cardsLeft(lost), 0);
  const some = play(['uma', ...Array(8).fill('nenhuma')]);
  assert.equal(some.end, 'preco');
  assert.deepEqual([some.mine.length, some.his.length], [1, 4]);
});

test('a mão que para no ar segue as faces apagadas do dado', () => {
  assert.equal(voidChance(100), 1 / 20);
  assert.equal(voidChance(50), 2 / 20);
  assert.equal(voidChance(20), 4 / 20);
  // só na hora do Romário, uma vez por partida
  assert.equal(slap(BAFO_START, 'todas', true).end, null);
  const last = play(['todas', 'todas']);
  assert.equal(romarioAtStake(last, 'uma'), true);
  assert.equal(romarioAtStake(last, 'nenhuma'), false);
  assert.equal(romarioAtStake(BAFO_START, 'todas'), false);
  assert.equal(slap(last, 'uma', true).end, 'apagado');
});

test('quando erra, o aviso diz o que ajustar', () => {
  assert.match(missLine(0.1, 0), /Fraco/);
  assert.match(missLine(1, 0), /Forte/);
  assert.match(missLine(BAFO_IDEAL_POWER, 0.9), /monte/);
});

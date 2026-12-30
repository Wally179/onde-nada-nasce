import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stringPath } from './mural-strings';

test('o barbante vai de alfinete a alfinete, com uma barriga', () => {
  assert.equal(stringPath({ x: 10, y: 20 }, { x: 210, y: 60 }), 'M10 20 Q110 68 210 60');
});

test('na mesma coluna o barbante faz a curva pelo lado, para não riscar o texto', () => {
  assert.equal(stringPath({ x: 100, y: 20 }, { x: 100, y: 120 }, 80), 'M100 20 Q20 70 100 120');
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ARM_START, ArmState, PushQuality, armLine, armResult, endSweep, markerAt, qualityAt, sweepMs } from './arm-wrestling';

const play = (push: PushQuality | null): ArmState => {
  let state = ARM_START;
  while (!armResult(state)) state = endSweep(state, push);
  return state;
};

test('o marcador vai e volta, e o empurrão vale mais perto do meio', () => {
  assert.equal(markerAt(0, 0), -1);
  assert.equal(markerAt(1, 0), 1);
  assert.equal(markerAt(0, 1), 1);
  assert.equal(qualityAt(markerAt(0.5, 3)), 'cheio');
  assert.equal(qualityAt(0.3), 'bom');
  assert.equal(qualityAt(-0.9), 'fora');
});

test('no ritmo vence, fora do ritmo ou parado perde', () => {
  assert.equal(armResult(play('cheio')), 'venceu');
  assert.equal(armResult(play('bom')), 'venceu');
  assert.equal(armResult(play('fora')), 'perdeu');
  assert.equal(armResult(play(null)), 'perdeu');
});

test('a partida é curta: ninguém passa de um minuto acertando ou errando sempre', () => {
  for (const push of ['cheio', 'bom', 'fora'] as const) {
    const { sweeps } = play(push);
    const ms = Array.from({ length: sweeps }, (_, i) => sweepMs(i)).reduce((a, b) => a + b, 0);
    assert.ok(ms > 4000 && ms < 60000, `${push}: ${ms}`);
  }
});

test('o ritmo aperta até um limite', () => {
  assert.ok(sweepMs(5) < sweepMs(0));
  assert.equal(sweepMs(100), sweepMs(200));
});

test('o Muro muda de conversa conforme o braço cai', () => {
  const at = (lean: number) => armLine({ lean, sweeps: 1, last: null });
  assert.equal(new Set([at(-1), at(0), at(1)]).size, 3);
});

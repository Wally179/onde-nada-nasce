import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JokeKind, LaughNpc, LaughState, PUNCH_SECONDS, WARN_SECONDS, answersFor, attack, holdStep, jokeParts, laughResult, phaseAt, playing, speakerOf, startLaugh,
} from './laugh';

const DT = 0.05;
type Player = (phase: 'aviso' | 'piada' | 'pausa') => boolean;

function hear(state: LaughState, player: Player): LaughState {
  const parts = jokeParts(speakerOf(state), state.round).length;
  let s = state;
  for (let t = 0; ; t += DT) {
    const now = phaseAt(t, parts);
    if (!now || laughResult(s)) return s;
    s = holdStep(s, now.phase, player(now.phase), DT);
  }
}

function play(npcs: LaughNpc[], player: Player, choose: (round: number) => JokeKind) {
  let s = startLaugh(npcs);
  while (!laughResult(s) && s.round < 30) {
    s = hear(s, player);
    if (!laughResult(s)) s = attack(s, choose(s.round));
  }
  return s;
}
const inTime: Player = phase => phase === 'piada';
const alternate = (r: number): JokeKind => (r % 2 ? 'serio' : 'besta');

test('segurar só na hora da piada e acertar o fraco dos dois ganha', () => {
  for (const npcs of [['muro', 'mecanica'], ['muro'], ['mecanica']] as LaughNpc[][]) {
    const s = play(npcs, inTime, alternate);
    assert.equal(laughResult(s), 'venceu', npcs.join());
    assert.ok(s.round >= 3 && s.round <= 7, `${npcs.join()}: ${s.round} rodadas`);
  }
});

test('não segurar nunca, ou segurar sem parar, perde', () => {
  assert.equal(laughResult(play(['muro', 'mecanica'], () => false, alternate)), 'perdeu');
  assert.equal(laughResult(play(['muro', 'mecanica'], () => true, () => 'absurdo')), 'perdeu');
});

test('sem ar, a pessoa é obrigada a soltar por um instante', () => {
  let s = startLaugh(['muro']);
  while (s.gasp === 0) s = holdStep(s, 'pausa', true, DT);
  assert.equal(s.air, 0);
  assert.ok(holdStep(s, 'piada', true, DT).you - s.you > 1);
});

test('cada um tem um fraco', () => {
  const s = attack(startLaugh(['muro', 'mecanica']), 'besta');
  assert.ok(s.npcs.muro! > s.npcs.mecanica! * 3);
});

test('gargalhada pega, mas não derruba o jogador sozinha', () => {
  const s = attack({ ...startLaugh(['muro', 'mecanica']), you: 97, npcs: { muro: 90, mecanica: 10 } }, 'besta');
  assert.deepEqual(playing(s), ['mecanica']);
  assert.equal(s.you, 99);
  assert.equal(speakerOf(s), 'mecanica');
});

test('a piada avisa, acontece e dá uma pausa', () => {
  assert.equal(phaseAt(0, 2)!.phase, 'aviso');
  assert.equal(phaseAt(WARN_SECONDS + 0.01, 2)!.phase, 'piada');
  assert.equal(phaseAt(WARN_SECONDS + PUNCH_SECONDS + 0.01, 2)!.phase, 'pausa');
  assert.equal(phaseAt(99, 2), null);
});

test('as três respostas são sempre de jeitos diferentes', () => {
  for (let r = 0; r < 12; r++) assert.equal(new Set(answersFor(r).map(a => a.kind)).size, 3);
});

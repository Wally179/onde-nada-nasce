import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  JokeKind, JokePhase, LaughNpc, LaughState, PAUSE_SECONDS, PUNCH_SECONDS, WARN_SECONDS, WAVES, answersFor, attack, holdStep, jokeOf, laughResult, phaseAt, playing, speakerOf, startLaugh,
} from './laugh';

const DT = 0.05;
const WAVE = WARN_SECONDS + PUNCH_SECONDS + PAUSE_SECONDS;
/** Se segura neste momento do desfecho, sabendo há quantos segundos esta onda começou. */
type Player = (phase: JokePhase, seconds: number) => boolean;

function hear(state: LaughState, player: Player): LaughState {
  let s = state;
  for (let t = 0; ; t += DT) {
    const now = phaseAt(t);
    if (!now || laughResult(s)) return s;
    s = holdStep(s, now.phase, player(now.phase, t - now.wave * WAVE), DT);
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

test('não segurar nunca perde', () => {
  assert.equal(laughResult(play(['muro', 'mecanica'], () => false, alternate)), 'perdeu');
});

test('tem folga: um terço de segundo atrasado nas duas pontas ainda ganha', () => {
  const late: Player = (_, t) => t > WARN_SECONDS + 0.33 && t < WARN_SECONDS + PUNCH_SECONDS + 0.33;
  assert.equal(laughResult(play(['muro', 'mecanica'], late, alternate)), 'venceu');
});

test('sem ar, a pessoa é obrigada a soltar por um instante', () => {
  let s = startLaugh(['muro']);
  while (s.gasp === 0) s = holdStep(s, 'pausa', true, DT);
  assert.equal(s.air, 0);
  assert.ok(holdStep(s, 'piada', true, DT).you > s.you);
});

test('toda piada tem começo e desfecho', () => {
  for (const id of ['muro', 'mecanica'] as LaughNpc[]) {
    for (let r = 0; r < 9; r++) assert.ok(jokeOf(id, r).setup && jokeOf(id, r).punch);
  }
});

test('cada um tem um fraco', () => {
  const s = attack(startLaugh(['muro', 'mecanica']), 'besta');
  assert.ok(s.npcs.muro! > s.npcs.mecanica! * 2);
});

test('gargalhada pega, mas não derruba o jogador sozinha', () => {
  const s = attack({ ...startLaugh(['muro', 'mecanica']), you: 97, npcs: { muro: 90, mecanica: 10 } }, 'besta');
  assert.deepEqual(playing(s), ['mecanica']);
  assert.equal(s.you, 99);
  assert.equal(speakerOf(s), 'mecanica');
});

test('a vontade vem em ondas, cada uma com aviso e pausa', () => {
  assert.deepEqual(phaseAt(0), { wave: 0, phase: 'aviso' });
  assert.equal(phaseAt(WARN_SECONDS + 0.01)!.phase, 'piada');
  assert.equal(phaseAt(WARN_SECONDS + PUNCH_SECONDS + 0.01)!.phase, 'pausa');
  assert.deepEqual(phaseAt(WAVE + 0.01), { wave: 1, phase: 'aviso' });
  assert.equal(phaseAt(WAVES * WAVE + 0.01), null);
});

test('as três respostas são sempre de jeitos diferentes', () => {
  for (let r = 0; r < 12; r++) assert.equal(new Set(answersFor(r).map(a => a.kind)).size, 3);
});

test('quem joga distraído ganha na maioria das vezes', () => {
  // Quase meio segundo atrasado, perde uma onda inteira em cada quatro e responde sem pensar
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const kinds: JokeKind[] = ['besta', 'serio', 'absurdo'];
  let wins = 0;
  for (let i = 0; i < 400; i++) {
    let missed = false;
    const player: Player = (_, t) => {
      if (t < DT) missed = random() < 0.25;
      return !missed && t > WARN_SECONDS + 0.45 && t < WARN_SECONDS + PUNCH_SECONDS + 0.45;
    };
    if (laughResult(play(['muro', 'mecanica'], player, () => kinds[Math.floor(random() * 3)])) === 'venceu') wins++;
  }
  assert.ok(wins >= 360, `${wins} vitórias em 400`);
});

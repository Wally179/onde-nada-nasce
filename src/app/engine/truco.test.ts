import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  Card, Rank, Suit, TARGET_SCORE, TrucoState, YOU, actor, answer, canRaise, endTrick, handResult, manilhaRank, newMatch, nextHand, playCard, raise, strength, trickWinner,
} from './truco';
import { decide, handPower, lineFor, tellOf } from './truco-npc';

const c = (rank: Rank, suit: Suit): Card => ({ rank, suit });
/** Gerador fixo, para as partidas de teste serem sempre iguais. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

const withHands = (npcs: string[], hands: Record<string, Card[]>, vira = c('4', 'ouros')): TrucoState => ({ ...newMatch(npcs, seeded(1)), hands, vira });
const HIGH = [c('5', 'paus'), c('5', 'copas'), c('3', 'ouros')];
const LOW = [c('4', 'paus'), c('6', 'copas'), c('7', 'ouros')];

function autoplay(npcs: string[], seed: number) {
  const rng = seeded(seed);
  let s = newMatch(npcs, rng);
  let steps = 0;
  let hands = 1;
  while (s.phase !== 'fimDoJogo') {
    assert.ok(++steps < 2000, 'a partida não termina');
    const who = actor(s);
    const before = s;
    if (who) {
      const move = decide(s, who, rng);
      s = move.kind === 'carta' ? playCard(s, who, move.card) : move.kind === 'truco' ? raise(s, who) : answer(s, who, move.reply);
    } else if (s.phase === 'fimDaVaza') s = endTrick(s);
    else { s = nextHand(s, rng); hands++; }
    assert.notEqual(s, before, 'jogada ignorada');
  }
  return { s, hands };
}

test('a manilha é a carta depois da virada e ganha de tudo, com paus no topo', () => {
  const vira = c('3', 'ouros');
  assert.equal(manilhaRank(vira), '4');
  assert.ok(strength(c('4', 'ouros'), vira) > strength(c('3', 'paus'), vira));
  assert.ok(strength(c('4', 'paus'), vira) > strength(c('4', 'copas'), vira));
  assert.equal(strength(c('A', 'paus'), vira), strength(c('A', 'ouros'), vira));
});

test('cartas distribuídas são todas diferentes', () => {
  const s = newMatch(['muro', 'mecanica'], seeded(7));
  const all = [...Object.values(s.hands).flat(), s.vira].map(x => x.rank + x.suit);
  assert.equal(all.length, 10);
  assert.equal(new Set(all).size, 10);
});

test('duas vazas levam a mão, e no empate vale quem fez a primeira', () => {
  assert.equal(handResult(['a']), undefined);
  assert.equal(handResult(['a', 'b']), undefined);
  assert.equal(handResult(['a', 'a']), 'a');
  assert.equal(handResult(['a', null]), 'a');
  assert.equal(handResult([null, 'b']), 'b');
  assert.equal(handResult(['a', 'b', null]), 'a');
  assert.equal(handResult([null, null]), undefined);
  assert.equal(handResult([null, null, null]), null);
  assert.equal(handResult(['a', 'b', 'c']), 'a');
});

test('uma mão jogada até o fim marca um tento', () => {
  let s = withHands(['muro'], { [YOU]: HIGH, muro: LOW });
  s = playCard(s, YOU, HIGH[0]);
  assert.equal(actor(s), 'muro');
  s = playCard(s, 'muro', LOW[0]);
  assert.equal(trickWinner(s), YOU);
  s = endTrick(s);
  assert.equal(actor(s), YOU);
  s = endTrick(playCard(playCard(s, YOU, HIGH[1]), 'muro', LOW[1]));
  assert.equal(s.phase, 'fimDaMao');
  assert.equal(s.score[YOU], 1);
  assert.equal(nextHand(s, seeded(2)).turn, 'muro');
});

test('ninguém joga fora da vez nem com carta que não tem', () => {
  const s = withHands(['muro'], { [YOU]: HIGH, muro: LOW });
  assert.equal(playCard(s, 'muro', LOW[0]), s);
  assert.equal(playCard(s, YOU, LOW[0]), s);
});

test('correr do truco entrega o que a mão valia; correr do seis entrega três', () => {
  const s = raise(withHands(['muro'], { [YOU]: LOW, muro: HIGH }), YOU);
  assert.equal(actor(s), 'muro');
  assert.equal(answer(s, 'muro', 'corre').score[YOU], 1);
  const seis = answer(s, 'muro', 'aumenta');
  assert.equal(seis.call?.value, 6);
  assert.equal(answer(seis, YOU, 'corre').score['muro'], 3);
  assert.equal(answer(seis, YOU, 'aceita').stake, 6);
});

test('quem pediu truco não pode aumentar de novo, e o outro pode', () => {
  const s = answer(raise(withHands(['muro'], { [YOU]: HIGH, muro: LOW }), YOU), 'muro', 'aceita');
  assert.equal(s.stake, 3);
  assert.equal(canRaise(s, YOU), false);
  assert.equal(canRaise(playCard(s, YOU, HIGH[0]), 'muro'), true);
});

test('a três, quem corre sai e os outros dois continuam', () => {
  let s = withHands(['muro', 'mecanica'], { [YOU]: HIGH, muro: LOW, mecanica: [c('K', 'ouros'), c('2', 'paus'), c('J', 'copas')] });
  s = answer(raise(s, YOU), 'muro', 'corre');
  assert.equal(actor(s), 'mecanica');
  s = answer(s, 'mecanica', 'aceita');
  assert.equal(s.stake, 3);
  s = playCard(s, YOU, HIGH[0]);
  assert.equal(actor(s), 'mecanica');
  s = playCard(s, 'mecanica', c('2', 'paus'));
  assert.equal(s.phase, 'fimDaVaza');
});

test('se quem levou a primeira vaza correu, vale a primeira de quem ficou', () => {
  let s = withHands(['muro', 'mecanica'], {
    [YOU]: [c('5', 'paus'), c('4', 'paus'), c('4', 'copas')],
    muro: [c('6', 'ouros'), c('3', 'ouros'), c('4', 'espadas')],
    mecanica: [c('6', 'copas'), c('Q', 'ouros'), c('2', 'paus')],
  });
  s = endTrick(playCard(playCard(playCard(s, YOU, c('5', 'paus')), 'muro', c('6', 'ouros')), 'mecanica', c('6', 'copas')));
  s = raise(playCard(s, YOU, c('4', 'paus')), 'muro');
  s = answer(answer(s, 'mecanica', 'aceita'), YOU, 'corre');
  s = endTrick(playCard(playCard(s, 'muro', c('3', 'ouros')), 'mecanica', c('Q', 'ouros')));
  s = endTrick(playCard(playCard(s, 'muro', c('4', 'espadas')), 'mecanica', c('2', 'paus')));
  assert.deepEqual(s.tricks, [YOU, 'muro', 'mecanica']);
  assert.equal(s.handWinner, 'muro');
  assert.equal(s.score['muro'], 3);
});

test('quem pediu truco e correu do seis passa a vez', () => {
  let s = withHands(['muro', 'mecanica'], { [YOU]: LOW, muro: HIGH, mecanica: [c('K', 'ouros'), c('2', 'paus'), c('J', 'copas')] });
  s = answer(raise(s, YOU), 'muro', 'aumenta');
  s = answer(s, 'mecanica', 'aceita');
  s = answer(s, YOU, 'corre');
  assert.equal(s.stake, 6);
  assert.equal(actor(s), 'muro');
});

test('partidas inteiras sempre acabam, com um vencedor e em poucas mãos', () => {
  for (const npcs of [['muro'], ['muro', 'mecanica']]) {
    let hands = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const r = autoplay(npcs, seed);
      assert.equal(r.s.players.filter(p => r.s.score[p] >= TARGET_SCORE).length, 1);
      hands += r.hands;
    }
    assert.ok(hands / 200 < 9, `${npcs.join('+')}: ${hands / 200} mãos em média`);
  }
});

test('o Muro corre de mão fraca, aceita mão boa e o jeito dele entrega', () => {
  const never = () => 0.99;
  const weak = raise(withHands(['muro'], { [YOU]: HIGH, muro: LOW }), YOU);
  const strong = raise(withHands(['muro'], { [YOU]: LOW, muro: [c('5', 'espadas'), c('2', 'paus'), c('K', 'ouros')] }), YOU);
  assert.ok(handPower(strong, 'muro') > handPower(weak, 'muro'));
  assert.deepEqual(decide(weak, 'muro', never), { kind: 'resposta', reply: 'corre' });
  assert.notDeepEqual(decide(strong, 'muro', never), { kind: 'resposta', reply: 'corre' });
  assert.notEqual(tellOf(weak, 'muro'), tellOf(strong, 'muro'));
  assert.equal(lineFor('muro', 'corre', () => 0), 'Leva. Leva, vai.');
});

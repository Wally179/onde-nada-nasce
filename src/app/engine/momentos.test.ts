import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CRUZADA_SLOTS, CRUZADA_WORDS, cellsOf, cruzadaDone, fillsSlot, lettersOf } from './cruzada';
import { OWN_SONGS, SONG_MS, WIND_TURNS, angleDelta, recordStep, wind } from './fita';
import { STOP_ROUNDS, judgeStop, stopScore, stopTease, stopWon, validStopWord } from './stop';

test('stop: só vale palavra com a letra sorteada, com acento ou não', () => {
  assert.equal(validStopWord('Navalha', 'N'), true);
  assert.equal(validStopWord('  nhambu-de-óculos ', 'N'), true);
  assert.equal(validStopWord('Ana', 'N'), false);
  assert.equal(validStopWord('n', 'N'), false);
  assert.equal(validStopWord('nnn', 'N'), false);
});

test('stop: três rodadas, com o N por último', () => {
  assert.equal(STOP_ROUNDS.length, 3);
  assert.equal(STOP_ROUNDS.at(-1), 'N');
});

test('stop: o júri decide, e letra errada nem chega nele', () => {
  const words = ['Bruno', 'Bxqzta', 'Xuxa', 'Bola'];
  assert.deepEqual(judgeStop(words, 'B', [true, false, true, true]), [true, false, false, true]);
  assert.deepEqual(judgeStop(words, 'B', null), [false, false, false, false]);
  assert.equal(stopScore([true, false, false, true]), 20);
  assert.equal(stopWon(60), false);
  assert.equal(stopWon(70), true);
});

test('cruzada: as palavras cabem nas casas e os cruzamentos batem', () => {
  const letters = new Map<string, string>();
  CRUZADA_SLOTS.forEach(slot => {
    cellsOf(slot).forEach((cell, i) => {
      assert.equal(letters.get(cell) ?? slot.answer[i], slot.answer[i], `cruzamento em ${cell}`);
      letters.set(cell, slot.answer[i]);
    });
  });
  assert.equal(CRUZADA_SLOTS.at(-1)!.answer, 'NADA');
  assert.equal(CRUZADA_WORDS.includes('NADA'), false);
});

test('cruzada: cada palavra só entra onde combina, e o NADA fica por último', () => {
  CRUZADA_WORDS.forEach(word => {
    const fits = CRUZADA_SLOTS.filter(slot => fillsSlot(slot, word));
    assert.equal(fits.length, 1, word);
  });
  assert.equal(cruzadaDone([]), false);
  assert.equal(cruzadaDone(CRUZADA_WORDS), true);
  assert.equal(lettersOf(CRUZADA_WORDS.slice(0, 1)).size, CRUZADA_WORDS[0].length);
});

test('fita: a caneta só rebobina girando para um lado', () => {
  assert.ok(Math.abs(angleDelta(3.1, -3.1) - (2 * Math.PI - 6.2)) < 1e-9);
  assert.equal(wind(0, -1), 0);
  assert.equal(wind(0, WIND_TURNS * 2 * Math.PI), 1);
  assert.equal(wind(0.9, 100), 1);
});

test('fita: gravando, o tempo anda e o chiado só conta fora da faixa', () => {
  const clean = recordStep({ done: 0, noisy: 0 }, 0.5, 100);
  assert.ok(clean.done > 0);
  assert.equal(clean.noisy, 0);
  assert.ok(recordStep({ done: 0, noisy: 0 }, 0.95, 100).noisy > 0);
  assert.equal(recordStep({ done: 0.999, noisy: 0 }, 0.5, 1000).done, 1);
});

test('fita: cada opção procura o arquivo da música escolhida', () => {
  assert.deepEqual(OWN_SONGS, {
    'fita-lenta': '/assets/audio/fita/homem-na-estrada.mp3',
    'fita-barulho': '/assets/audio/fita/jackie-tequila.mp3',
    'fita-forro': '/assets/audio/fita/meu-vaqueiro.mp3',
  });
});

test('fita: cada música toca até o limite de 40 segundos', () => {
  assert.equal(SONG_MS, 40_000);
});

test('stop: quem está do lado zomba da resposta que o júri recusou', () => {
  const words = ['Nair', 'Noruega', 'Niterói', 'navalha'];
  const verdict = [true, false, true, true];
  assert.equal(stopTease(words, 'N', verdict, ['muro'], 0), "MURO: 'Noruega é animal por acaso agora?'");
  assert.equal(stopTease(words, 'N', verdict, ['muro', 'mecanica'], 1), "MECÂNICA: 'Noruega é animal por acaso agora?'");
  assert.equal(stopTease(words, 'N', [true, true, true, true], ['muro'], 0), '');
  assert.equal(stopTease(words, 'N', null, ['muro'], 0), '', 'sem júri ninguém zomba');
  assert.equal(stopTease(['', 'Ana', '', ''], 'N', [false, false, false, false], ['muro'], 0), '', 'letra errada ou vazio não é com o júri');
  assert.equal(stopTease(words, 'N', verdict, [], 0), '');
});

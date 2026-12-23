import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FM_MAX, FM_MIN, FM_START, STATIONS, TARGET, ANNOUNCER_LINES, commentFor, isTuned, nearestStation, signalOf } from './radio';

test('a estação certa só pega em cima dela', () => {
  assert.equal(isTuned(TARGET.freq), true);
  assert.equal(isTuned(TARGET.freq + 0.1), true);
  assert.equal(isTuned(TARGET.freq + 0.3), false);
  assert.equal(isTuned(FM_START), false);
});

test('o sinal cresce conforme chega perto e some longe', () => {
  assert.ok(signalOf(TARGET, 96.9) > signalOf(TARGET, 96.6));
  assert.equal(signalOf(TARGET, 90), 0);
  assert.equal(nearestStation(98.8), null);
});

test('as estações cabem no mostrador e não se atropelam', () => {
  STATIONS.forEach((s, i) => {
    assert.ok(s.freq > FM_MIN && s.freq < FM_MAX);
    assert.equal(nearestStation(s.freq)?.station, s);
    if (i) assert.ok(s.freq - STATIONS[i - 1].freq > 1.8);
  });
});

test('a Mecânica comenta a estação ou diz se está quente ou frio', () => {
  assert.equal(commentFor(89.5), STATIONS[0].comment);
  assert.notEqual(commentFor(98.5), commentFor(107));
});

test('cada estação de voz tem o seu próprio arquivo', () => {
  const files = STATIONS.filter(s => s.kind === 'voz').map(s => s.file);
  assert.ok(files.every(Boolean));
  assert.equal(new Set(files).size, files.length);
});

test('o locutor dá a notícia do pai do Romário e cita o Raça Negra', () => {
  assert.match(ANNOUNCER_LINES.join(), /Romário/);
  assert.match(ANNOUNCER_LINES[ANNOUNCER_LINES.length - 1], /Raça Negra/);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_FACTS, MAX_RECENT_MESSAGES, addFacts, appendMessages, changedMemoryIds, describeEvent, emptyMemory,
  mergeMemories, normalizeMemories, normalizeMemory, setSummaries,
} from './npc-memory';

test('cada participante de uma conversa em grupo lembra de todas as falas', () => {
  const result = appendMessages({}, ['muro', 'mecanica'], [
    { role: 'user', content: 'Prometo que volto.' },
    { role: 'npc', content: 'Acho bom.', speaker: 'muro' },
  ]);
  assert.equal(result['muro'].recentMessages.length, 2);
  assert.equal(result['mecanica'].recentMessages[1].speaker, 'muro');
});

test('appendMessages não altera o objeto original', () => {
  const original = { muro: emptyMemory('muro') };
  appendMessages(original, ['muro'], [{ role: 'user', content: 'oi' }]);
  assert.equal(original.muro.recentMessages.length, 0);
});

test('a memória curta guarda só as últimas falas', () => {
  const many = Array.from({ length: MAX_RECENT_MESSAGES + 5 }, (_, i) => ({ role: 'user' as const, content: 'fala ' + i }));
  const result = appendMessages({}, ['muro'], many);
  assert.equal(result['muro'].recentMessages.length, MAX_RECENT_MESSAGES);
  assert.equal(result['muro'].recentMessages.at(-1)?.content, 'fala ' + (MAX_RECENT_MESSAGES + 4));
});

test('lembranças se acumulam sem repetir e respeitam o limite', () => {
  let m = addFacts({}, { muro: ['O jogador prometeu voltar.'] });
  m = addFacts(m, { muro: ['o jogador prometeu voltar.', 'O jogador mentiu sobre a carta.'] });
  assert.deepEqual(m['muro'].facts, ['O jogador prometeu voltar.', 'O jogador mentiu sobre a carta.']);

  const lots = Array.from({ length: MAX_FACTS + 3 }, (_, i) => 'fato ' + i);
  const capped = addFacts({}, { muro: lots });
  assert.equal(capped['muro'].facts.length, MAX_FACTS);
  assert.equal(capped['muro'].facts[0], 'fato 3');
});

test('resumo vazio não apaga o anterior', () => {
  const m = setSummaries(setSummaries({}, { muro: 'Conversaram sobre a tia.' }), { muro: '   ' });
  assert.equal(m['muro'].summarizedContext, 'Conversaram sobre a tia.');
});

test('saves antigos sem lembranças são normalizados', () => {
  const m = normalizeMemory({ npcId: 'muro', summarizedContext: 'x', recentMessages: [{ role: 'user', content: 'oi' }, { bad: true }] }, 'muro');
  assert.deepEqual(m.facts, []);
  assert.equal(m.recentMessages.length, 1);
  assert.deepEqual(normalizeMemories(null), {});
});

test('a memória do servidor vence a do save', () => {
  const local = { muro: { ...emptyMemory('muro'), summarizedContext: 'velho' }, tia: emptyMemory('tia') };
  const remote = { muro: { ...emptyMemory('muro'), summarizedContext: 'novo' } };
  const merged = mergeMemories(local, remote);
  assert.equal(merged['muro'].summarizedContext, 'novo');
  assert.ok(merged['tia']);
});

test('detecta quais memórias mudaram desde a última gravação', () => {
  const memories = { muro: emptyMemory('muro'), mecanica: emptyMemory('mecanica') };
  const saved = { muro: JSON.stringify(memories.muro) };
  assert.deepEqual(changedMemoryIds(memories, saved), ['mecanica']);
});

test('acontecimento descreve a ação e o resultado, com tamanho limitado', () => {
  assert.match(describeEvent('abro a janela', 'O ar entra parado.'), /abro a janela.*O ar entra parado/);
  assert.ok(describeEvent('x', 'y'.repeat(1000)).length <= 400);
});

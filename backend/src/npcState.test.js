const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeStates, sceneStateText, sanitizeBroke } = require('./npcState');
const { sanitize } = require('./routes/dialogue');

const NORMAL = { behavior: 'alegre', trigger: 'citar o Vazio' };
const LOST = { behavior: 'vazio', trigger: null };

test('aceita só estados completos de quem está na conversa', () => {
  assert.deepEqual(normalizeStates({ a: NORMAL, b: { trigger: 'x' }, fora: NORMAL }, ['a', 'b']), { a: NORMAL });
  assert.deepEqual(normalizeStates(undefined, ['a']), {});
});

test('o gatilho some do prompt depois que o personagem quebrou', () => {
  assert.match(sceneStateText(NORMAL), /GATILHO/);
  assert.doesNotMatch(sceneStateText(LOST), /GATILHO/);
  assert.equal(sceneStateText(undefined), '');
});

test('só quebra quem ainda tem gatilho', () => {
  assert.deepEqual(sanitizeBroke(['a', 'b', 'fora'], { a: NORMAL, b: LOST }), ['a']);
  assert.deepEqual(sanitizeBroke('a', { a: NORMAL }), []);
});

test('quem quebra não ganha fala de reserva nem vira ação livre', () => {
  const result = sanitize({ replies: [], actionIntent: 'mostrar a carta' }, ['a'], ['a']);
  assert.deepEqual(result.replies, []);
  assert.equal(result.actionIntent, null);
  assert.deepEqual(result.broke, ['a']);
});

test('sem quebra, uma resposta vazia da IA ainda vira fala', () => {
  assert.equal(sanitize({}, ['a']).replies.length, 1);
});

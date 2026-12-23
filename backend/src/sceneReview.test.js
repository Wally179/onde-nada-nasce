const { test } = require('node:test');
const assert = require('node:assert/strict');
const { normalizeItems, reviewPrompt, sanitizeReview } = require('./sceneReview');

const GOALS = [{ id: 'observou', text: 'observar o vendedor', leaves: false }];
const OPTIONS = [{ id: 'B', text: 'Deixar a Mecânica observar o vendedor.', leaves: false }, { id: 'D', text: 'Subir na carroça.', leaves: true }];
const NOTHING = { goals: [], remove: [], rewrite: {}, now: null };
const HAPPENED = 'Você olha de perto. Ele não pisca. A carroça parou de vez.';
const DESCRIPTION = 'O cavalo está solto no pátio.';
const review = raw => sanitizeReview(raw, { goals: GOALS, options: OPTIONS, happened: HAPPENED, description: DESCRIPTION });
const change = over => ({ options: [{ id: 'B', verdict: 'feito', proof: 'Ele não pisca.', text: null, ...over }] });

test('resposta vazia ou malformada não mexe em nada', () => {
  for (const raw of [null, {}, 'x', { goals: 'observou', options: {}, outdated: 1, now: 3 }, { options: [null, 'B'] }]) {
    assert.deepEqual(review(raw), NOTHING);
  }
});

test('só tira opção conhecida e com citação que existe na narração', () => {
  assert.deepEqual(review(change({})).remove, ['B']);
  assert.deepEqual(review(change({ proof: 'Ele sorriu para você.' })).remove, []);
  assert.deepEqual(review(change({ proof: 'Ele' })).remove, []);
  assert.deepEqual(review(change({ id: 'Z' })).remove, []);
  assert.deepEqual(review({ goals: ['observou', 'x'] }).goals, ['observou']);
});

test('ação que falhou não conclui objetivo nem opção', () => {
  const raw = { ...change({}), goals: ['observou'] };
  assert.deepEqual(sanitizeReview(raw, { goals: GOALS, options: OPTIONS, failed: true, happened: HAPPENED }), NOTHING);
});

test('uma saída da cena só some se for impossível', () => {
  assert.deepEqual(review(change({ id: 'D' })).remove, []);
  assert.deepEqual(review(change({ id: 'D', verdict: 'impossivel' })).remove, ['D']);
});

test('reescreve só com prova e texto curto', () => {
  const rewrite = over => review(change({ id: 'D', verdict: 'texto_errado', proof: 'A carroça parou', ...over })).rewrite;
  assert.deepEqual(rewrite({ text: 'Seguir a pé.' }), { D: 'Seguir a pé.' });
  assert.deepEqual(rewrite({ text: 'x'.repeat(200) }), {});
  assert.deepEqual(rewrite({ text: 'Seguir a pé.', proof: 'inventado aqui' }), {});
});

test('a frase nova só entra se corrige um trecho real da descrição', () => {
  assert.equal(review({ outdated: 'cavalo está solto', now: 'O cavalo foi embora.' }).now, 'O cavalo foi embora.');
  assert.equal(review({ outdated: 'trecho que não existe', now: 'O cavalo foi embora.' }).now, null);
  assert.equal(review({ goals: ['observou'], outdated: 'cavalo está solto', now: 'O cavalo foi embora.' }).now, null);
});

test('o prompt leva narração, conversa, objetivos e quais opções avançam a história', () => {
  const p = reviewPrompt({ recentLog: ['> olhar'], conversation: ['Jogador: some daqui'] }, normalizeItems(GOALS), normalizeItems(OPTIONS));
  for (const part of ['> olhar', 'some daqui', '[observou]', 'Subir na carroça. (SAI DA CENA)']) assert.ok(p.includes(part), part);
});

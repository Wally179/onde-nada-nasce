const { test } = require('node:test');
const assert = require('node:assert/strict');
const { applyCheck, checkPrompt, normalizeItems, reviewPrompt, sanitizeReview } = require('./sceneReview');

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
  const raw = { outdated: 'cavalo está solto', now: 'A carroça não anda mais.', nowProof: 'A carroça parou de vez.' };
  assert.equal(review(raw).now, raw.now);
  assert.equal(review({ ...raw, outdated: 'trecho que não existe' }).now, null);
  assert.equal(review({ ...raw, nowProof: 'O cavalo foi embora.' }).now, null);
  assert.equal(review({ ...raw, nowProof: null }).now, null);
  assert.equal(review({ ...raw, goals: ['observou'] }).now, null);
});

test('texto novo e botão tirado só ficam se a segunda leitura aprovar', () => {
  const draft = { goals: [], remove: ['B'], rewrite: { D: 'Seguir a pé.' }, now: 'A fila acabou.' };
  const ok = id => ({ id, invented: null, contradicts: null, ok: true });
  const gone = { id: 'B', why: 'já foi feito', stillPossible: false };
  assert.deepEqual(applyCheck(draft, { checks: [ok('cena'), ok('D')], removed: [gone] }), draft);
  assert.deepEqual(applyCheck(draft, { checks: [{ ...ok('cena'), contradicts: 'D' }, ok('D')], removed: [gone] }), { ...draft, now: null });
  assert.deepEqual(applyCheck(draft, { checks: [ok('cena'), ok('D')], removed: [{ ...gone, stillPossible: true }] }), { ...draft, remove: [], now: null });
  for (const raw of [null, {}, { checks: 'x' }, { checks: [null] }, { checks: [{ ...ok('cena'), invented: 'a fila acabou' }, { id: 'D', ok: 'sim' }] }]) {
    assert.deepEqual(applyCheck(draft, raw), NOTHING);
  }
});

test('a segunda leitura vê os botões como vão ficar, e nem é pedida sem mudança', () => {
  const body = { recentLog: [HAPPENED], description: DESCRIPTION };
  assert.equal(checkPrompt(body, OPTIONS, { ...NOTHING, goals: ['observou'] }), null);
  const p = checkPrompt(body, OPTIONS, { goals: [], remove: ['B'], rewrite: { D: 'Seguir a pé.' }, now: 'A carroça parou.' });
  assert.ok(p.includes('[cena] A carroça parou.') && p.includes('[D] Seguir a pé.') && p.includes('antes era "Subir na carroça."'));
  const [onScreen, gone] = p.split('BOTÕES QUE VÃO SUMIR:');
  assert.ok(!onScreen.includes('Deixar a Mecânica observar') && gone.includes('Deixar a Mecânica observar'));
});

test('o prompt leva narração, conversa, objetivos e quais opções avançam a história', () => {
  const p = reviewPrompt({ recentLog: ['> olhar'], conversation: ['Jogador: some daqui'] }, normalizeItems(GOALS), normalizeItems(OPTIONS));
  for (const part of ['> olhar', 'some daqui', '[observou]', 'Subir na carroça. (SAI DA CENA)']) assert.ok(p.includes(part), part);
});

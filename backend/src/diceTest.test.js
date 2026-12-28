const { test } = require('node:test');
const assert = require('node:assert/strict');
const { sanitizeTest, sanitizeConsequences, sanitizeOutcomes, sanitizeTalkTest, talkResultText } = require('./diceTest');

const options = { maxHpDamage: 0, sanitizeFacts: () => ({}) };
const outcomes = over => ({
  sucesso: { narrative: 'abre', itemFound: 'Canivete suíço' }, preco: { narrative: 'abre e dói' },
  falha: { narrative: 'não abre', itemFound: 'Canivete suíço' }, apagado: { narrative: 'não há porta', hiddenPathFound: 'x' }, ...over,
});

test('aceita um teste válido, com ou sem acento, e converte o risco em dificuldade', () => {
  assert.deepEqual(sanitizeTest({ stat: 'agility', risk: 'Difícil', who: 'muro' }, ['muro']), { stat: 'agility', dc: 16, who: 'muro' });
});

test('quem não está presente não rola: age o jogador', () => {
  assert.equal(sanitizeTest({ stat: 'agility', risk: 'arriscado', who: 'mecanica' }, ['muro']).who, null);
});

test('recusa atributo ou risco inventado', () => {
  assert.equal(sanitizeTest({ stat: 'sorte', risk: 'arriscado' }, []), null);
  assert.equal(sanitizeTest({ stat: 'agility', risk: 'constructor' }, []), null);
  assert.equal(sanitizeTest(null, []), null);
});

test('limita custos e só fere o corpo onde é permitido', () => {
  const r = sanitizeConsequences({ narrative: 'x', sanityCost: 999, staminaCost: -4, hpDamage: 5 }, options);
  assert.deepEqual([r.sanityCost, r.staminaCost, r.hpDamage], [20, 0, 0]);
});

test('preço sempre custa; falha não dá prêmio; número apagado tira sanidade', () => {
  const r = sanitizeOutcomes(outcomes(), options);
  assert.equal(r.sucesso.itemFound, 'Canivete suíço');
  assert.equal(r.preco.staminaCost, 5);
  assert.equal(r.falha.itemFound, null);
  assert.deepEqual([r.apagado.sanityCost, r.apagado.hiddenPathFound, r.apagado.vazioPerturba], [5, null, true]);
});

test('sem os quatro textos não há desfechos', () => {
  assert.equal(sanitizeOutcomes(outcomes({ falha: {} }), options), null);
  assert.equal(sanitizeOutcomes(null, options), null);
});

test('conversa: só mentir, convencer e intimidar viram teste', () => {
  assert.deepEqual(sanitizeTalkTest({ kind: 'mentir', risk: 'dificil' }), { kind: 'mentir', dc: 16 });
  assert.equal(sanitizeTalkTest({ kind: 'elogiar', risk: 'dificil' }), null);
  assert.match(talkResultText({ kind: 'mentir', tier: 'falha' }), /NÃO FUNCIONOU/);
  assert.equal(talkResultText({ kind: 'mentir', tier: 'toString' }), null);
});

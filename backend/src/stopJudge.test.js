const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');

let answer;
let asked;
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'express') return { Router: () => ({ routes: {}, get() {}, post(path, fn) { this.routes[path] = fn; } }) };
  if (request === '@google/genai') {
    return { GoogleGenAI: class { constructor() { this.models = { generateContent: async p => { asked = p; return answer(); } }; } } };
  }
  return load.call(this, request, ...rest);
};
const router = require('./routes/stopJudge');
Module._load = load;

async function call(body) {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  const { log, error } = console;
  console.log = console.error = () => {};
  asked = null;
  try {
    await router.routes['/']({ body }, res);
  } finally {
    Object.assign(console, { log, error });
  }
  return res;
}

const sheet = { letter: 'N', answers: [{ category: 'Nome', word: 'Nara' }, { category: 'Animal', word: 'nhxqz' }] };

test('devolve o veredito do júri, um por resposta', async () => {
  answer = () => ({ text: '{"vale":[true,false]}' });
  const res = await call(sheet);
  assert.deepEqual(res.body, { valid: [true, false] });
  assert.match(asked.contents, /nhxqz/);
});

test('letra errada não vale nem que o júri diga que sim', async () => {
  answer = () => ({ text: '{"vale":[true]}' });
  const res = await call({ letter: 'N', answers: [{ category: 'Nome', word: 'Ana' }] });
  assert.deepEqual(res.body, { valid: [false] });
});

for (const [name, reply] of [
  ['IA fora do ar', () => { throw new Error('sem chave'); }],
  ['resposta sem um veredito por palavra', () => ({ text: '{"vale":[true]}' })],
]) {
  test(`${name}: erro, sem aceitar nada`, async () => {
    answer = reply;
    const res = await call(sheet);
    assert.equal(res.code, 503);
    assert.equal(res.body.valid, undefined);
  });
}

test('pedido fora do formato é recusado sem chamar a IA', async () => {
  for (const body of [{}, { letter: 'NN', answers: sheet.answers }, { letter: 'N', answers: [{ category: 'Outra', word: 'x' }] }]) {
    assert.equal((await call(body)).code, 400);
    assert.equal(asked, null);
  }
});

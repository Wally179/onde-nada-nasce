const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('module');

// sem rede e sem dependências instaladas: o express só guarda a rota e o Gemini responde o que o teste mandar
let answer;
const load = Module._load;
Module._load = function (request, ...rest) {
  if (request === 'express') return { Router: () => ({ routes: {}, get() {}, post(path, fn) { this.routes[path] = fn; } }) };
  if (request === '@google/genai') {
    return { GoogleGenAI: class { constructor() { this.models = { generateContent: async () => answer() }; } } };
  }
  return load.call(this, request, ...rest);
};
const router = require('./routes/freeAction');
Module._load = load;

async function call() {
  const res = { code: 200, body: null, status(c) { this.code = c; return this; }, json(b) { this.body = b; return this; } };
  const { log, error } = console;
  console.log = console.error = () => {};
  try {
    await router.routes['/']({ body: { action: 'olhar', nodeContext: {}, playerStats: {} } }, res);
  } finally {
    Object.assign(console, { log, error });
  }
  return res;
}

for (const [name, reply] of [
  ['IA fora do ar', () => { throw new Error('sem chave'); }],
  ['IA responde lixo', () => ({ text: 'isto não é JSON' })],
]) {
  test(`${name}: responde erro e não cobra sanidade do jogador`, async () => {
    answer = reply;
    const res = await call();
    assert.equal(res.code, 503);
    assert.ok(res.body.error);
    assert.equal(res.body.sanityCost, undefined);
    assert.equal(res.body.narrative, undefined);
  });
}

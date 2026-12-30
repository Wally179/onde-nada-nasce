const test = require('node:test');
const assert = require('node:assert/strict');

process.env.GEMINI_API_KEY = 'chave-de-teste';
const { callGemini } = require('./routes/freeAction');

const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// Gemini sem cota em todos os modelos; o Groq responde o que for passado
function stub(t, groq) {
  const calls = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    if (!String(url).includes('api.groq.com')) return reply(429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'sem cota' } });
    calls.push(JSON.parse(options.body));
    return groq();
  });
  return calls;
}

const ok = () => reply(200, { choices: [{ message: { content: '{"vale":[true]}' } }] });

test('sem cota no Gemini, o Groq responde', async t => {
  process.env.GROQ_API_KEY = 'gsk-teste';
  const calls = stub(t, ok);
  assert.equal(await callGemini('Pergunta', undefined, 'Responda em JSON', { models: ['gemini-x'], temperature: 0.1 }), '{"vale":[true]}');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].model, 'openai/gpt-oss-120b');
  assert.equal(calls[0].temperature, 0.1);
  assert.deepEqual(calls[0].messages, [{ role: 'system', content: 'Responda em JSON' }, { role: 'user', content: 'Pergunta' }]);
});

test('sem chave do Groq, continua falhando como antes', async t => {
  delete process.env.GROQ_API_KEY;
  const calls = stub(t, ok);
  await assert.rejects(callGemini('Pergunta', undefined, 'JSON', { models: ['gemini-x'] }), /All models failed: gemini-x/);
  assert.equal(calls.length, 0);
});

test('Groq também sem cota: falha e diz quem tentou', async t => {
  process.env.GROQ_API_KEY = 'gsk-teste';
  stub(t, () => reply(429, { error: { message: 'limite' } }));
  await assert.rejects(callGemini('Pergunta', undefined, 'JSON', { models: ['gemini-x'] }), /All models failed: gemini-x, groq/);
});

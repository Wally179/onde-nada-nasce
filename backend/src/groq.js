/** IA reserva: só entra quando nenhum modelo do Gemini responde e o servidor tem GROQ_API_KEY. */
const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const DEFAULT_MODEL = 'openai/gpt-oss-120b';

const hasGroq = () => !!process.env.GROQ_API_KEY;

async function callGroq(userPrompt, systemInstruction, temperature, timeoutMs) {
  const model = process.env.GROQ_MODEL || DEFAULT_MODEL;
  const res = await fetch(GROQ_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
    body: JSON.stringify({
      model,
      messages: [{ role: 'system', content: systemInstruction }, { role: 'user', content: userPrompt }],
      temperature,
      ...(model.startsWith('openai/gpt-oss') && { reasoning_effort: 'low' }),
      response_format: { type: 'json_object' },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const text = (await res.json()).choices?.[0]?.message?.content;
  if (!text) throw new Error('Groq respondeu vazio');
  return text;
}

module.exports = { callGroq, hasGroq };

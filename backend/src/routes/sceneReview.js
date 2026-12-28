const express = require('express');
const { callGemini } = require('./freeAction');
const { CHECK_PROMPT, REVIEW_PROMPT, applyCheck, checkPrompt, evidenceOf, normalizeItems, reviewPrompt, sanitizeReview } = require('../sceneReview');

const router = express.Router();

// Tarefa simples e o jogador está esperando: o modelo leve primeiro, que também poupa a cota das ações livres
const REVIEW_MODELS = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-3.5-flash'];
const REVIEW_TEMPERATURE = 0.1;
// O jogo espera 10 s pela revisão inteira: passou disso, ficam só os objetivos conseguidos
const CHECK_TIMEOUT_MS = 4000;

const ask = (prompt, system, customKey) =>
  callGemini(prompt, customKey, system, { models: REVIEW_MODELS, temperature: REVIEW_TEMPERATURE }).then(JSON.parse);

/** Segunda leitura do que muda na tela. Se ela falhar ou demorar, nada disso muda. */
async function checkChanges(body, options, review) {
  const prompt = checkPrompt(body, options, review);
  if (!prompt) return review;
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('a conferência demorou')), CHECK_TIMEOUT_MS); });
  try {
    return applyCheck(review, await Promise.race([ask(prompt, CHECK_PROMPT, body.customKey), late]));
  } catch (err) {
    console.error('[scene-review] Mudanças descartadas:', err.message);
    return applyCheck(review, null);
  } finally {
    clearTimeout(timer);
  }
}

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  const goals = normalizeItems(body.goals);
  const options = normalizeItems(body.options);
  if (!goals.length && !options.length) return res.status(400).json({ error: 'options ou goals são obrigatórios.' });

  try {
    const raw = await ask(reviewPrompt(body, goals, options), REVIEW_PROMPT, body.customKey);
    const review = sanitizeReview(raw, { goals, options, ...evidenceOf(body) });
    res.json(await checkChanges(body, options, review));
  } catch (err) {
    // Sem revisão a cena segue como estava
    console.error('[scene-review] Erro:', err);
    res.json(sanitizeReview(null, { goals, options }));
  }
});

module.exports = router;

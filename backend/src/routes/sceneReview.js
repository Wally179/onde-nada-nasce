const express = require('express');
const { callGemini } = require('./freeAction');
const { REVIEW_PROMPT, evidenceOf, normalizeItems, reviewPrompt, sanitizeReview } = require('../sceneReview');

const router = express.Router();

// Tarefa simples e o jogador está esperando: o modelo leve primeiro, que também poupa a cota das ações livres
const REVIEW_MODELS = ['gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-3.5-flash'];
const REVIEW_TEMPERATURE = 0.1;

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  const goals = normalizeItems(body.goals);
  const options = normalizeItems(body.options);
  if (!goals.length && !options.length) return res.status(400).json({ error: 'options ou goals são obrigatórios.' });

  try {
    const text = await callGemini(reviewPrompt(body, goals, options), body.customKey, REVIEW_PROMPT, { models: REVIEW_MODELS, temperature: REVIEW_TEMPERATURE });
    res.json(sanitizeReview(JSON.parse(text), { goals, options, ...evidenceOf(body) }));
  } catch (err) {
    // Sem revisão a cena segue como estava
    console.error('[scene-review] Erro:', err);
    res.json(sanitizeReview(null, { goals, options }));
  }
});

module.exports = router;

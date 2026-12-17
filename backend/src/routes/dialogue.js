const express = require('express');
const { callGemini } = require('./freeAction');

const router = express.Router();

const MAX_MESSAGE_CHARS = 600;
const MAX_RECENT_MESSAGES = 10;

const SYSTEM_PROMPT = `Você interpreta UM personagem (NPC) de "Onde Nada Nasce", um RPG de texto de horror psicológico cósmico que se passa no Brasil em maio de 1994 (sem celular, sem internet; comunicação à distância só por orelhão com fichas).

REGRAS:
1. Fale SEMPRE como o personagem descrito no perfil: personalidade, medos, estilo de fala, o que ele sabe e o que nunca faria. Fale em primeira pessoa, em português do Brasil, com gírias dos anos 90 quando couber.
2. Respostas curtas: de 1 a 4 frases. Pode incluir uma ação breve entre asteriscos (ex.: *cruza os braços*).
3. Respeite o ESTADO DO MUNDO: grupo atual, relações e inventário. O jogador não tem itens fora do inventário. Use as relações para dosar o tom: confiança baixa = desconfiado; afeto alto = mais próximo; tensão alta = ríspido ou magoado.
4. Se houver outros personagens presentes na cena, o NPC pode citá-los ou reagir a eles, mas você só fala pelo seu personagem.
5. Espelhe o tom do jogador. Intimidade e romance são sutis ("show, don't tell") e nunca rotulados.
6. O NPC não sabe nada do sobrenatural além do que o jogador contou.

Responda EXCLUSIVAMENTE com um objeto JSON válido:
{
  "reply": "a fala do personagem",
  "newSummarizedContext": "resumo atualizado, em até 3 frases, de tudo o que já foi conversado entre o jogador e este personagem (inclua o resumo anterior)"
}`;

const FALLBACK = {
  reply: '*olha pra você por um segundo longo demais, como se não tivesse escutado* ...Fala de novo?',
  newSummarizedContext: null,
};

function profileText(profile, npcId) {
  if (!profile) return `Personagem: ${npcId}`;
  return [
    `Nome: ${profile.nomeReal} ("${profile.codinome}"), ${profile.idade} anos.`,
    `Aparência: ${profile.aparencia}`,
    `Personalidade: ${profile.personalidade}`,
    `Passado: ${profile.passado}`,
    `Relação com o protagonista: ${profile.relacaoProtagonista}`,
    `Por que se importa: ${profile.porqueSeImporta}`,
    `Medos: ${profile.medos}`,
    `O que sabe: ${profile.oQueSabe}`,
    `O que nunca faria: ${profile.oQueNuncaFaria}`,
    `Estilo de fala: ${profile.estiloDeFala}`,
  ].join('\n');
}

function historyText(memoryContext) {
  const recent = Array.isArray(memoryContext?.recentMessages) ? memoryContext.recentMessages.slice(-MAX_RECENT_MESSAGES) : [];
  const lines = recent
    .filter(m => m && typeof m.content === 'string')
    .map(m => `${m.role === 'npc' ? 'NPC' : 'JOGADOR'}: ${m.content}`);
  return lines.length ? lines.join('\n') : '(nenhuma ainda)';
}

router.post('/', async (req, res) => {
  const { npcId, npcProfile, message, gameContext, memoryContext } = req.body ?? {};
  const customKey = req.body?.customApiKey || req.body?.customKey;

  if (typeof npcId !== 'string' || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'npcId e message são obrigatórios.' });
  }

  const profile = npcProfile && typeof npcProfile === 'object' ? npcProfile : null;
  const others = Array.isArray(gameContext?.othersPresent) ? gameContext.othersPresent.join(', ') : '';
  const pronouns = gameContext?.playerProfile?.pronouns || 'Ele/Dele';

  const userPrompt = `PERFIL DO PERSONAGEM QUE VOCÊ INTERPRETA:
${profileText(profile, npcId)}

CENA ATUAL:
- Local: ${gameContext?.currentNode || 'Desconhecido'}
- O que está acontecendo: ${gameContext?.sceneDescription || 'Não especificado'}
- Outros presentes: ${others || 'ninguém além de vocês dois'}

O JOGADOR:
- Nome: ${gameContext?.playerProfile?.name || 'Desconhecido'}
- Pronomes que você DEVE usar para o jogador: ${pronouns}

ESTADO DO MUNDO (fatos já estabelecidos; NUNCA contradiga):
${gameContext?.worldSummary || 'Sem registros.'}

RESUMO DAS CONVERSAS ANTERIORES COM ESTE PERSONAGEM:
${memoryContext?.summarizedContext || '(nenhum)'}

ÚLTIMAS FALAS:
${historyText(memoryContext)}

O JOGADOR DIZ AGORA: "${message.slice(0, MAX_MESSAGE_CHARS)}"

Responda APENAS com o JSON especificado.`;

  try {
    const text = await callGemini(userPrompt, customKey, SYSTEM_PROMPT);
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (parseErr) {
      console.error('[dialogue] Resposta não é JSON:', text);
      return res.json(FALLBACK);
    }
    res.json({
      reply: typeof parsed.reply === 'string' && parsed.reply.trim() ? parsed.reply : FALLBACK.reply,
      newSummarizedContext: typeof parsed.newSummarizedContext === 'string' ? parsed.newSummarizedContext : null,
    });
  } catch (err) {
    console.error('[dialogue] Erro:', err);
    res.json(FALLBACK);
  }
});

module.exports = router;

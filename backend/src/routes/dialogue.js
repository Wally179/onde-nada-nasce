const express = require('express');
const { callGemini } = require('./freeAction');
const { memoryText } = require('../memoryPrompt');
const { BREAK_RULES, normalizeStates, sceneStateText, sanitizeBroke } = require('../npcState');

const { TALK_RULES, sanitizeTalkTest, talkResultText } = require('../diceTest');

const router = express.Router();

const MAX_MESSAGE_CHARS = 600;
const MAX_NEW_FACTS = 3;
const MAX_FACT_CHARS = 200;
const MAX_SUMMARY_CHARS = 1500;
const MAX_ACTION_CHARS = 300;
const MAX_PARTICIPANTS = 4;
// Quanto uma única fala pode mudar cada eixo da relação (confiança, afeto, tensão)
const MAX_REL_DELTA = 3;
const REL_AXES = ['confianca', 'afeto', 'tensao'];

const SYSTEM_PROMPT = `Você interpreta os personagens (NPCs) de uma conversa em "Onde Nada Nasce", um RPG de texto de horror psicológico cósmico que se passa no Brasil em maio de 1994 (sem celular, sem internet; comunicação à distância só por orelhão com fichas).

É SÓ CONVERSA: ninguém sai do lugar, ninguém pega ou entrega itens, nada de ação que mude a história. Gestos pequenos entre asteriscos são permitidos (ex.: *cruza os braços*).
Se o jogador tentar FAZER algo em vez de só falar (sair, ir a algum lugar, pegar, abrir, procurar, mexer em algo, chamar alguém de outro lugar, levar alguém junto, atacar...), os personagens reagem só com fala, NÃO narre nem execute a ação, e preencha "actionIntent" com a ação em uma frase curta na voz do jogador (ex.: "Vamos até o orelhão da esquina ligar pra Tia Maria."). Fala normal, perguntas e combinar planos sem executar NÃO são ação: deixe "actionIntent" como null.

REGRAS:
1. Cada personagem fala SEMPRE como o seu perfil: personalidade, medos, estilo de fala, o que sabe e o que nunca faria. Primeira pessoa, português do Brasil, gírias dos anos 90 quando couber.
2. Respostas curtas: de 1 a 3 frases por personagem. Numa conversa em grupo, responda com quem faria sentido falar (pelo menos um); os personagens podem reagir uns aos outros, discordar ou se provocar.
3. Respeite o ESTADO DO MUNDO: grupo atual, relações e inventário. Use as relações para dosar o tom: confiança baixa = desconfiado; afeto alto = mais próximo; tensão alta = ríspido ou magoado.
4. MEMÓRIA (IMPORTANTE): cada personagem lembra de TUDO o que já ouviu e viu do jogador: as lembranças permanentes, o resumo, as últimas falas e as ações que o jogador fez na frente dele. Retome assuntos antigos quando couber, não repita perguntas já respondidas, cobre promessas e aponte mentiras e contradições. Nunca finja que esqueceu.
5. O protagonista, o Muro e a Mecânica são um casal a três de longa data: o Muro e a Mecânica estão juntos há 5 anos, e o protagonista com os dois há 3. É ROTINA, não segredo nem drama: ninguém anuncia nem dá nome, o vínculo aparece no cotidiano (intimidade de quem divide a casa e a cama, apelidos, piadas internas, ciúme bobo, cuidado sem palavras). O jogador deve perceber pelos detalhes. NÃO faça discursos sobre a relação, sobre esconder ou sobre preconceito. Se o jogador perguntar o que eles são, respondam com naturalidade, como quem acha a pergunta óbvia (a Mecânica com ironia; o Muro curto e meio sem graça). Na frente de estranhos são discretos por hábito. Espelhe o tom do jogador: se ele for frio, eles estranham; se for carinhoso, retribuem.
6. Os NPCs não sabem nada do sobrenatural além do que o jogador contou ou do que viveram juntos.
7. RELAÇÃO: avalie como ESTA fala do jogador afeta cada personagem e devolva em "relChanges" números inteiros de -${MAX_REL_DELTA} a ${MAX_REL_DELTA} para cada eixo:
   - confianca: sobe com honestidade, coerência e cumprir o que disse; cai com mentiras, contradições e segredos descobertos.
   - afeto: sobe com cuidado, apoio, humor que o personagem curte e lembrar de coisas dele; cai com desprezo, grosseria e indiferença.
   - tensao: sobe com provocação, pressão, tomar partido contra ele; cai com pedido de desculpas e acalmar os ânimos.
   Papo comum muda pouco ou nada (0). Reserve ±3 para falas marcantes. Um personagem pode gostar do que outro detestou.

${TALK_RULES}

${BREAK_RULES}

Responda EXCLUSIVAMENTE com um objeto JSON válido:
{
  "test": { "kind": "mentir|convencer|intimidar", "risk": "arriscado|dificil|desesperador" } ou null,
  "replies": [ { "npcId": "id do personagem", "reply": "a fala dele" } ],
  "relChanges": { "id do personagem": { "confianca": 0, "afeto": 0, "tensao": 0 } },
  "summaries": { "id do personagem": "resumo atualizado, em até 6 frases, em terceira pessoa (ex.: 'O jogador agradeceu ao Muro por ir junto; o Muro desconversou, mas ficou tocado.'), de tudo o que este personagem já conversou e viu com o jogador; junte o resumo anterior com o que aconteceu agora, sem perder nada importante" },
  "newFacts": { "id do personagem": ["só o que for NOVO e marcante nesta fala e que ele deve lembrar para sempre, em uma frase curta em terceira pessoa: promessas, segredos, revelações, mentiras descobertas, nomes, gostos, presentes, ofensas, pedidos de desculpa. Não repita lembranças que ele já tem. Lista vazia se nada marcante."] },
  "actionIntent": "a ação que o jogador tentou fazer, em uma frase, ou null",
  "broke": ["id de quem teve o GATILHO acionado nesta fala; lista vazia se ninguém"]
}`;

const FALLBACK_REPLY = '*olha pra você por um segundo longo demais, como se não tivesse escutado* ...Fala de novo?';

function profileText(profile, npcId) {
  if (!profile || typeof profile !== 'object') return `Personagem: ${npcId} (sem ficha; improvise alguém comum do lugar, coerente com a cena).`;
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

/** Aceita o formato antigo (npcId, npcProfile, memoryContext) e o novo (npcIds, npcProfiles, memoryContexts). */
function normalizeRequest(body) {
  const ids = Array.isArray(body.npcIds) ? body.npcIds : [body.npcId];
  const npcIds = ids.filter((id, i, all) => typeof id === 'string' && id && all.indexOf(id) === i).slice(0, MAX_PARTICIPANTS);
  const profiles = body.npcProfiles && typeof body.npcProfiles === 'object'
    ? body.npcProfiles
    : { [body.npcId]: body.npcProfile };
  const memories = body.memoryContexts && typeof body.memoryContexts === 'object'
    ? body.memoryContexts
    : { [body.npcId]: body.memoryContext };
  const names = body.npcNames && typeof body.npcNames === 'object' ? body.npcNames : {};
  return { npcIds, profiles, memories, names };
}

function clampDelta(value) {
  const n = Math.round(Number(value) || 0);
  return Math.max(-MAX_REL_DELTA, Math.min(MAX_REL_DELTA, n));
}

function sanitize(parsed, npcIds, broke = []) {
  const replies = (Array.isArray(parsed?.replies) ? parsed.replies : [])
    .filter(r => r && npcIds.includes(r.npcId) && typeof r.reply === 'string' && r.reply.trim())
    .map(r => ({ npcId: r.npcId, reply: r.reply.trim() }))
    // Falas seguidas do mesmo personagem viram uma só
    .reduce((acc, r) => {
      const last = acc[acc.length - 1];
      if (last && last.npcId === r.npcId) last.reply += ' ' + r.reply;
      else acc.push({ ...r });
      return acc;
    }, []);
  // Quem quebrou tem a reação escrita pelo jogo; os outros podem ficar sem palavras
  if (!replies.length && !broke.length) replies.push({ npcId: npcIds[0], reply: FALLBACK_REPLY });

  const relChanges = {};
  for (const id of npcIds) {
    const raw = parsed?.relChanges?.[id];
    if (!raw || typeof raw !== 'object') continue;
    const deltas = {};
    for (const axis of REL_AXES) {
      const d = clampDelta(raw[axis]);
      if (d) deltas[axis] = d;
    }
    if (Object.keys(deltas).length) relChanges[id] = deltas;
  }

  const summaries = {};
  for (const id of npcIds) {
    const s = parsed?.summaries?.[id];
    if (typeof s === 'string' && s.trim()) summaries[id] = s.trim().slice(0, MAX_SUMMARY_CHARS);
  }
  const newFacts = sanitizeFacts(parsed?.newFacts, npcIds);
  const intent = parsed?.actionIntent;
  const actionIntent = typeof intent === 'string' && intent.trim() ? intent.trim().slice(0, MAX_ACTION_CHARS) : null;
  return { replies, relChanges, summaries, newFacts, actionIntent: broke.length ? null : actionIntent, broke };
}

/** Lembranças novas por personagem: só textos curtos, poucos por fala, só de quem participa. */
function sanitizeFacts(raw, npcIds) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of npcIds) {
    const list = Array.isArray(raw[id]) ? raw[id] : [];
    const facts = list
      .filter(f => typeof f === 'string' && f.trim())
      .map(f => f.trim().slice(0, MAX_FACT_CHARS))
      .slice(0, MAX_NEW_FACTS);
    if (facts.length) out[id] = facts;
  }
  return out;
}

router.post('/', async (req, res) => {
  const body = req.body ?? {};
  const { message, gameContext } = body;
  const customKey = body.customApiKey || body.customKey;
  const { npcIds, profiles, memories, names } = normalizeRequest(body);
  const states = normalizeStates(body.npcStates, npcIds);

  if (!npcIds.length || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'npcIds e message são obrigatórios.' });
  }

  const others = Array.isArray(gameContext?.othersPresent) ? gameContext.othersPresent.join(', ') : '';
  const pronouns = gameContext?.playerProfile?.pronouns || 'Ele/Dele';
  const participants = npcIds.map(id => `### ${names[id] || id} (id: ${id})
${profileText(profiles[id], id)}
${sceneStateText(states[id])}
${memoryText(memories[id], names[id] || id, names)}`).join('\n\n');

  const diceText = talkResultText(body.diceResult);

  const userPrompt = `PERSONAGENS NA CONVERSA (${npcIds.length > 1 ? 'conversa em grupo' : 'conversa a sós'}):
${participants}

CENA ATUAL:
- Local: ${gameContext?.currentNode || 'Desconhecido'}
- O que está acontecendo: ${gameContext?.sceneDescription || 'Não especificado'}
- Outros por perto (não participam da conversa): ${others || 'ninguém'}

O JOGADOR:
- Nome: ${gameContext?.playerProfile?.name || 'Desconhecido'}
- Pronomes que vocês DEVEM usar para o jogador: ${pronouns}

ESTADO DO MUNDO (fatos já estabelecidos; NUNCA contradiga):
${gameContext?.worldSummary || 'Sem registros.'}

O JOGADOR DIZ AGORA: "${message.slice(0, MAX_MESSAGE_CHARS)}"

${diceText ? `\n${diceText}\n` : ''}
Responda APENAS com o JSON especificado. Use só estes ids: ${npcIds.join(', ')}.`;

  let result;
  try {
    const text = await callGemini(userPrompt, customKey, SYSTEM_PROMPT);
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (parseErr) {
      console.error('[dialogue] Resposta não é JSON:', text);
    }
    // Uma tentativa de mentir, convencer ou intimidar espera o dado antes de alguém responder
    const broke = sanitizeBroke(parsed?.broke, states);
    const test = diceText || broke.length ? null : sanitizeTalkTest(parsed?.test);
    if (test) return res.json({ test, replies: [] });
    result = sanitize(parsed, npcIds, broke);
  } catch (err) {
    console.error('[dialogue] Erro:', err);
    result = sanitize(null, npcIds);
  }

  // Campos antigos mantidos para clientes que ainda falam com um NPC só.
  res.json({
    ...result,
    reply: result.replies[0]?.reply ?? '',
    newSummarizedContext: result.summaries[npcIds[0]] ?? null,
  });
});

module.exports = router;
module.exports.sanitize = sanitize;

const express = require('express');
const { GoogleGenAI } = require('@google/genai');

const { memoryText } = require('../memoryPrompt');

const router = express.Router();

const MAX_MEMORY_NPCS = 6;
const MAX_RECENT_IN_ACTION = 12;
const MAX_NEW_FACTS = 3;
const MAX_FACT_CHARS = 200;
const MAX_ACTION_HP_DAMAGE = 5;
/** Modelo que não responde nesse tempo é trocado pelo próximo, para o jogador não ficar preso esperando. */
const MODEL_TIMEOUT_MS = 15000;

const { FOUND_ITEM_RULES, enforceFoundItems, listedName } = require('../foundItems');
const { FREE_ACTION_RULES, FREE_ACTION_SCHEMA, sanitizeConsequences, sanitizeOutcomes, sanitizeTest } = require('../diceTest');

// Get configured AI instance
const getAI = (customKey) => {
  return new GoogleGenAI({ apiKey: customKey || process.env.GEMINI_API_KEY });
};

// All candidate models for generateContent
const ALL_MODELS = [
  'gemini-2.0-flash',
  'gemini-2.0-flash-lite',
  'gemini-3-flash-preview',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash',
];

// Sorted model order (populated by benchmark, default fallback order)
let sortedModels = ['gemini-3-flash-preview', 'gemini-2.0-flash', 'gemini-3.1-flash-lite'];
let benchmarkResults = null;

const SYSTEM_PROMPT = `Você é o Mestre de Jogo (Narrador) de um RPG de texto de survival horror psicológico cósmico chamado "Onde Nada Nasce". Sua função é interpretar a ação livre do jogador, calcular a viabilidade com base nos atributos dos personagens e retornar EXCLUSIVAMENTE um objeto JSON válido, avançando a narrativa.

[O MUNDO E O CONTEXTO HISTÓRICO]
1. O jogo se passa no Brasil, em maio de 1994. 
2. A tecnologia é analógica: não existem telefones celulares, internet ou smartphones. A comunicação à distância é feita estritamente por Telefones Públicos (Orelhões da Telesp) usando fichas.
3. O país vive o caos da transição para o Plano Real e a histeria midiática do sequestro do pai do Romário. As autoridades estão ocupadas. O protagonista está institucionalmente isolado.

[A NATUREZA DO HORROR: A EROSÃO DA REALIDADE]
Esta é a regra de ouro da sua narrativa. O horror do jogo NÃO vem de monstros com garras ou sangue. O horror vem da AUSÊNCIA absoluta e implacável.
1. A ameaça não é um espaço oco ou um monstro, é uma força ativa e silenciosa de apagamento da realidade e das leis da física.
2. Quando a anomalia ataca, descreva a privação sensorial DE FORMA SUTIL. O som não "fica baixo", ele cessa artificialmente, como uma fita pausada. A luz não "apaga", o espaço simplesmente não reflete fótons.
3. Cause fobia através da falta de detalhes e da quebra do cotidiano. Em um lugar afetado, o café perde o calor, a textura da parede parece irreal, a gravidade pesa de forma errada.
4. Os NPCs afetados não gritam nem viram zumbis. Eles entram em dissociação psicológica profunda. Perdem a expressão, deixam de piscar e bloqueiam a quebra cognitiva com apatia mecânica.
5. SUTILEZA ABSOLUTA (REGRA DE OURO): NUNCA use a palavra "Nada" ou "Vazio" de forma forçada, clichê ou como trocadilho (ex: NÃO DIGA "cheiro de nada", "olhou para o nada" ou "o Vazio atacou"). Evite até mesmo capitalizar e nomear a entidade. Descreva O EFEITO de sua passagem: descreva o que deixou de existir, como "o ar estéril que queima os pulmões", "a ausência de temperatura", ou "a estática morta no rádio". Deixe o horror nas entrelinhas.

[OS PERSONAGENS E ATRIBUTOS]
1. Protagonista (Estudante de História): Inteligência máxima. Sagaz, investigativo, mas fraco fisicamente.
2. Mecânica (A Musa Cética): Agilidade e Carisma máximos. Resolve problemas sociais, burla sistemas e fura filas.
3. Ed. Física (O Muro): Força máxima e Instinto. Intimida, protege fisicamente e arromba portas.
O Protagonista, a Mecânica e o Muro são um casal a três de longa data (o Muro e a Mecânica há 5 anos, o protagonista com eles há 3). É rotina, não segredo nem drama: nunca anuncie nem rotule; mostre pelo cotidiano (intimidade de quem divide casa e cama, apelidos, cuidado). Na frente de estranhos são discretos por hábito.
Sempre julgue a intenção do jogador cruzando com quem o está acompanhando.

[REGRAS MECÂNICAS DA AÇÃO LIVRE]
1. Magia, tecnologia moderna, invocar armas do nada ou agir fora dos anos 90 são TERMINANTEMENTE INVÁVEIS. O jogador drena sanidade tentando isso por dissonância cognitiva.
2. Armas comuns são inúteis contra sombras ou o Vazio.
3. Se a ação envolve um item escondido ou um caminho oculto listado no contexto da cena, e a dedução foi inteligente, APROVE.
4. NUNCA permita que o jogador mate NPCs aliados sem consequências irreversíveis.
5. DESSENSIBILIZAÇÃO E SANIDADE: Avalie a Sanidade atual do jogador. Quanto MENOR a sanidade, mais ele alucina e mais influenciado pela anomalia ele é nas descrições. PORÉM, ele sofre CADA VEZ MENOS dano de sanidade em eventos assustadores comuns (ele já se machucou tanto que está dormente). Só aplique danos altos (5+) em situações de horror extremo.
6. COERÊNCIA COM O ESTADO DO MUNDO: Respeite o grupo atual, as relações e o inventário informados. O jogador NÃO tem itens fora do inventário (se ele destruiu a carta, ela não existe mais). Quem não está em "NPCs presentes" NÃO está na cena; só entra pela regra 12. Use as relações (confiança, afeto, tensão) para dosar como cada NPC reage.
7. AÇÕES DA CENA: o contexto pode listar ações da cena com id. Se o que o jogador escreveu corresponde claramente a uma delas (mesmo com outras palavras), preencha "sceneActionId" com o id e, em "narrative", escreva UMA frase curta só com o gesto do jogador (ex.: "Você bate na porta do quarto ao lado e chama os dois."), sem descrever o resultado nem a cena seguinte: o jogo já narra isso logo depois. Se a ação estiver marcada como indisponível, NÃO preencha sceneActionId; narre por que não funciona agora. Se a ação da cena diz QUEM age (ex.: "Deixar a Mecânica observar..."), só corresponde se o jogador pediu que essa pessoa aja; se é o jogador ou outra pessoa que faz, NÃO corresponde: julgue normalmente. Ação marcada com MUDA DE CENA só corresponde se o jogador disse que faz exatamente aquilo agora; na dúvida, ela não corresponde.
${FOUND_ITEM_RULES} Da mesma forma, se a ação física cansa (correr, pular, procurar intensamente), VOCÊ DEVE OBRIGATORIAMENTE subtrair fôlego preenchendo "staminaCost" (> 0). A narrativa de consequências precisa existir de forma idêntica nos campos mecânicos do JSON.
10. CONVERSA: se o jogador só quer puxar conversa com quem já está na cena (ex.: "conversar com o Muro", "falar com os dois", "perguntar à Mecânica como ela está"), preencha "talkTo" com os ids desses NPCs (da lista de NPCs presentes) e narre em uma frase o jogador se aproximando; o próprio jogador abre a conversa depois. Observar, analisar, examinar, seguir, tocar ou sacudir alguém NÃO é conversa: "talkTo" fica [] e a ação tem resultado (com teste, se puder dar errado). Chamar alguém para OUTRO lugar (ex.: "chamar o Muro e a Mecânica pro quarto pra conversar") NÃO é conversa: é trazer a pessoa; use a ação da cena correspondente, se houver, e narre só a chegada, sem diálogo.
11. MEMÓRIA DOS PERSONAGENS: o contexto traz o que cada personagem presente lembra (conversas, promessas, o que viu o jogador fazer). Os NPCs reagem coerentes com isso: se acabaram de combinar algo na conversa, agem de acordo; se o jogador prometeu e não cumpriu, eles cobram. Em "npcFacts" registre, para cada personagem presente que VIU ou PARTICIPOU desta ação, só o que for marcante e que ele vai lembrar para sempre (uma frase curta em terceira pessoa); lista vazia se nada marcante.
12. QUEM ENTRA E QUEM SAI: a cena mostra na tela só quem está nela, então o texto e os campos têm de bater. O jogador só pode trazer quem está em "Pessoas por perto que ele pode chamar". Se ele chama, grita por, acorda, bate na porta ou vai buscar uma delas, ela SEMPRE reage (sem teste), mesmo que na mesma ação ele também chame ou fale com quem já está presente (aí "talkTo" fica []): se a lista diz VEM, narre a chegada em até duas frases e ponha o id em "arrived"; se diz NÃO VEM AINDA, ponha o id em "refused" e narre só o jogador chamando, em uma frase: a resposta dela já está escrita e o jogo mostra logo depois, então não diga que ela respondeu, calou ou apareceu. Isto vale mesmo que exista uma ação da cena INDISPONÍVEL parecida (bater na porta dela, por exemplo). Só citar o nome de alguém não é chamar. Qualquer outra pessoa chamada NÃO aparece: no máximo responde de longe ou ninguém ouve. Se ele pede que alguém de "Vieram a pedido do jogador" vá embora ou volte a dormir, narre a saída e ponha o id em "left". Vir até o jogador NÃO é aceitar viajar com ele: nunca narre que a pessoa entrou no grupo ou foi arrumar a mala.
13. FALAS: quando um personagem falar em "narrative", escreva a fala em linha própria, com o nome em maiúsculas e aspas simples (ex.: MECÂNICA: 'Três livros? Sério?').

${FREE_ACTION_RULES}

[FORMATO DE SAÍDA OBRIGATÓRIO]
Sua resposta deve ser ÚNICA e EXCLUSIVAMENTE um objeto JSON válido, NENHUM texto fora do JSON é permitido. Use este schema exato:
{
  "approved": boolean (true se a ação foi inteligente/viável, false caso contrário),
  "narrative": "A descrição imersiva do resultado, mantendo o tom opressivo e sutil. Se approved for false, explique imersivamente por que falhou.",
  "sanityCost": inteiro (0 para neutro, número positivo (ex: 5) para dano mental em falhas. NUNCA aplique cura de sanidade, o Vazio não cura),
  "staminaCost": inteiro (custo de energia para ações físicas, ex: 1 a 10),
  "hpDamage": inteiro (0 quase sempre; de 1 a 5 SÓ em cena de fuga ou confronto, quando a ação machuca o corpo do jogador),
  "itemFound": "nome do item achado, da lista da cena ou permitido pela regra 8, senão null",
  "itemInfo": { "kind": "consumivel|dinheiro|chave", "effect": "folego|vida|sanidade, ou null", "description": "...", "useText": "...", "opens": "o que a chave abre, ou null" } só quando "itemFound" não está na lista da cena, senão null,
  "itemUsed": "nome exato do item do inventário que esta ação consumiu (comeu, bebeu, passou) ou da chave que abriu o que abria, senão null",
  "itemLost": "nome do item perdido, se houver, senão null",
  "hiddenPathFound": "ID do nó se um caminho secreto for descoberto e a ação tiver sido aprovada, senão null",
  "sceneActionId": "id de uma AÇÃO DA CENA (lista no contexto) se a ação do jogador corresponder claramente a ela, senão null",
  "talkTo": ["ids dos NPCs presentes com quem o jogador quer conversar (regra 10), senão []"],
  "arrived": ["ids de quem chegou à cena nesta ação (regra 12), senão []"],
  "refused": ["ids de quem foi chamado e não vem ainda (regra 12), senão []"],
  "left": ["ids de quem foi embora nesta ação (regra 12), senão []"],
${FREE_ACTION_SCHEMA}
  "npcFacts": { "id do personagem presente": ["lembrança marcante desta ação (regra 11)"] },
  "vazioPerturba": boolean (true SÓ quando a ação ou o resultado é perturbador o bastante para o Vazio invadir a mente do jogador: horror, desespero, algo muito tenso. A cena e o som ficam sombrios por alguns instantes. false em ações comuns)
}`;

/**
 * Benchmark a single model. Returns { model, latencyMs } or { model, error }.
 */
async function benchmarkModel(model, customKey) {
  const start = Date.now();
  try {
    const ai = getAI(customKey);
    await ai.models.generateContent({
      model,
      contents: 'Responda apenas: {"ok":true}',
      config: {
        temperature: 0,
        maxOutputTokens: 10,
        responseMimeType: 'application/json',
      },
    });
    const latencyMs = Date.now() - start;
    return { model, latencyMs, available: true };
  } catch (err) {
    const latencyMs = Date.now() - start;
    const isRateLimit = err.status === 429 || err.message?.includes('RESOURCE_EXHAUSTED');
    return { model, latencyMs, available: false, error: isRateLimit ? 'rate_limited' : err.message };
  }
}

/**
 * GET /api/free-action/benchmark
 * Tests all models in parallel and returns them sorted by speed.
 * Also caches the sorted order for subsequent free-action calls.
 */
router.get('/benchmark', async (req, res) => {
  console.log('[benchmark] Starting model benchmark...');
  
  // Run all benchmarks in parallel for speed
  const results = await Promise.all(ALL_MODELS.map(m => benchmarkModel(m)));
  
  // Sort: available models first (by latency), then unavailable ones
  results.sort((a, b) => {
    if (a.available && !b.available) return -1;
    if (!a.available && b.available) return 1;
    return a.latencyMs - b.latencyMs;
  });
  
  // Update the cached sorted order (only available models)
  const availableModels = results.filter(r => r.available).map(r => r.model);
  if (availableModels.length > 0) {
    sortedModels = availableModels;
  }
  
  benchmarkResults = results;
  
  console.log('[benchmark] Results:', results.map(r => 
    `${r.model}: ${r.available ? r.latencyMs + 'ms' : 'UNAVAILABLE (' + r.error + ')'}`
  ).join(', '));
  console.log('[benchmark] Model order:', sortedModels.join(' → '));
  
  res.json({
    models: results,
    sortedOrder: sortedModels,
  });
});

/**
 * Calls Gemini using the benchmark-sorted model order.
 * On rate limit, skips to next model immediately (no waiting).
 */
async function callGemini(userPrompt, customKey, systemInstruction = SYSTEM_PROMPT, { models = sortedModels, temperature = 0.7 } = {}) {
  const errors = [];
  const ai = getAI(customKey);
  
  for (const model of models) {
    try {
      console.log(`[gemini] Using model: ${model}`);
      const start = Date.now();
      const response = await ai.models.generateContent({
        model,
        contents: userPrompt,
        config: {
          systemInstruction,
          temperature,
          responseMimeType: 'application/json',
          httpOptions: { timeout: MODEL_TIMEOUT_MS },
        },
      });
      console.log(`[gemini] ${model} responded in ${Date.now() - start}ms`);
      return response.text;
    } catch (err) {
      const isRateLimit = err.status === 429 || err.message?.includes('RESOURCE_EXHAUSTED');
      const isNotFound = err.status === 404;
      
      console.log(`[gemini] ${model} failed: ${isRateLimit ? 'rate limited' : isNotFound ? 'not found' : err.message}`);
      errors.push({ model, error: err.message });
      
      // Skip to next model immediately — don't wait on rate limits
      continue;
    }
  }
  
  throw new Error(`All models failed: ${errors.map(e => e.model).join(', ')}`);
}

/** Memória de quem está na cena, para o Mestre manter os NPCs coerentes com o que já viveram. */
function npcMemoryBlock(memories, names) {
  if (!memories || typeof memories !== 'object') return '(ninguém por perto)';
  const nameMap = names && typeof names === 'object' ? names : {};
  const ids = Object.keys(memories).slice(0, MAX_MEMORY_NPCS);
  if (!ids.length) return '(ninguém por perto)';
  return ids.map(id => `### ${nameMap[id] || id} (id: ${id})\n${memoryText(memories[id], nameMap[id] || id, nameMap, MAX_RECENT_IN_ACTION)}`).join('\n\n');
}

function sanitizeNpcFacts(raw, allowedIds) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const id of allowedIds) {
    const facts = (Array.isArray(raw[id]) ? raw[id] : [])
      .filter(f => typeof f === 'string' && f.trim())
      .map(f => f.trim().slice(0, MAX_FACT_CHARS))
      .slice(0, MAX_NEW_FACTS);
    if (facts.length) out[id] = facts;
  }
  return out;
}

router.post('/', async (req, res) => {
  try {
    const { action, nodeContext, playerStats, inventory, companion, customKey, playerProfile, worldSummary, sceneActions } = req.body;
    const memoryBlock = npcMemoryBlock(req.body.npcMemories, req.body.npcNames);
    const fromChat = Array.isArray(req.body.fromChatWith) ? req.body.fromChatWith.filter(id => typeof id === 'string') : [];
    const actions = Array.isArray(sceneActions) ? sceneActions.filter(a => a && typeof a.id === 'string') : [];

    if (!action || !nodeContext) {
      return res.status(400).json({ error: 'action e nodeContext são obrigatórios.' });
    }

    const nearby = (Array.isArray(nodeContext.npcsPorPerto) ? nodeContext.npcsPorPerto : []).filter(n => n && typeof n.id === 'string');
    const guests = (Array.isArray(nodeContext.npcsDeVisita) ? nodeContext.npcsDeVisita : []).filter(id => typeof id === 'string');

    const fleeing = !!(nodeContext.chase || nodeContext.emFuga);
    const improvise = !fleeing && nodeContext.podeImprovisar !== false;
    const foundHere = (Array.isArray(nodeContext.achadosAqui) ? nodeContext.achadosAqui : []).filter(n => typeof n === 'string');

    // Build the user prompt with full scene context
    const userPrompt = `CONTEXTO DA CENA:
- Local: ${nodeContext.location}
- Descrição: ${nodeContext.baseDescription}
- Detalhes do ambiente: ${nodeContext.freeActionContext?.environmentDetails || 'Não especificado'}
- Itens que dá para encontrar aqui (lista completa): ${JSON.stringify(nodeContext.freeActionContext?.hiddenItems || [])}
- Achados fora da lista: ${improvise ? 'permitidos pela regra 8' : 'NÃO permitidos agora (nem comida, nem dinheiro)'}
- Já achados aqui: ${foundHere.join(', ') || 'nada'}
- Ações possíveis esperadas: ${JSON.stringify(nodeContext.freeActionContext?.possibleActions || [])}
- Ações proibidas: ${JSON.stringify(nodeContext.freeActionContext?.forbiddenActions || [])}
- Caminhos ocultos: ${JSON.stringify(nodeContext.freeActionContext?.hiddenPaths || [])}
- NPCs presentes: ${JSON.stringify(nodeContext.npcsPresentes || [])}
- Pessoas por perto que ele pode chamar: ${nearby.map(n => `${n.name} (id: ${n.id}), ${n.where}. ${n.refuses ? 'NÃO VEM AINDA' : 'VEM'}${n.how ? ': ' + n.how : ''}`).join('; ') || 'ninguém'}
- Vieram a pedido do jogador: ${guests.join(', ') || 'ninguém'}
- Restrições do nó: ${nodeContext.fourthOptionConstraints || 'Nenhuma'}
- Ações da cena: ${actions.length ? actions.map(a => `[${a.id}] ${a.text}${a.leaves && !nodeContext.chase ? ' (MUDA DE CENA)' : ''}${a.secret ? ' (SEGREDO: vale se o jogador escrever isso ou algo bem próximo; NUNCA cite, sugira ou insinue)' : ''}${a.available ? '' : ' (INDISPONÍVEL: ' + (a.hint || 'ainda não') + ')'}`).join('; ') : 'nenhuma'}

ESTADO DO JOGADOR:
- Nome: ${playerProfile?.name || 'Desconhecido'}
- Gênero/Apresentação: ${playerProfile?.gender || 'Masculino'}
- Pronomes que a IA DEVE USAR: ${playerProfile?.pronouns || 'Ele/Dele'}. ATENÇÃO: Concorde em gênero, número e grau todas as descrições fisiológicas ou psicológicas usando rigidamente os pronomes escolhidos (${playerProfile?.pronouns || 'Ele/Dele'}).
- Stats: HP ${playerStats.hp}/${playerStats.maxHp}, Sanidade ${playerStats.sanity}, Stamina ${playerStats.stamina}
- Força: ${playerStats.strength}, Agilidade: ${playerStats.agility}, Inteligência: ${playerStats.intelligence}, Carisma: ${playerStats.charisma} (escala de 1 a 5; o valor soma no d20)
- Inventário: ${JSON.stringify(inventory)}
- Companheiro(s): ${companion || 'Nenhum (sozinho)'}

ESTADO DO MUNDO (fatos já estabelecidos; NUNCA contradiga):
${worldSummary || 'Sem registros.'}

MEMÓRIA DOS PERSONAGENS PRESENTES (o que cada um já ouviu e viu do jogador; NUNCA contradiga):
${memoryBlock}
${fromChat.length ? `\nO jogador decidiu esta ação NO MEIO DE UMA CONVERSA com ${fromChat.map(id => req.body.npcNames?.[id] || id).join(', ')}: continue a partir do que acabaram de conversar (está nas últimas falas acima).\n` : ''}
AÇÃO DO JOGADOR: "${action}"

Avalie esta ação e responda APENAS com o JSON especificado.`;

    const responseText = await callGemini(userPrompt, customKey);

    // Parse JSON response
    let result;
    try {
      result = JSON.parse(responseText);
    } catch (parseErr) {
      console.error('Failed to parse Gemini response:', responseText);
      result = {
        approved: false,
        narrative: 'Algo estranho acontece. Sua mente falha ao processar a ação e você sente um arrepio na espinha. Melhor tentar outra coisa.',
        sanityCost: 3,
        staminaCost: 0,
        itemFound: null,
        itemLost: null,
        hiddenPathFound: null,
        vazioPerturba: false,
      };
    }

    // Só cenas de perigo ferem o corpo; nas outras a IA não pode tirar vida
    const limits = {
      maxHpDamage: nodeContext.chase || nodeContext.combate ? MAX_ACTION_HP_DAMAGE : 0,
      sanitizeFacts: raw => sanitizeNpcFacts(raw, Object.keys(req.body.npcMemories || {})),
      callable: nearby.filter(n => !n.refuses).map(n => n.id),
      refusing: nearby.filter(n => n.refuses).map(n => n.id),
      guests,
    };
    // Um teste só vale com os quatro desfechos escritos; sem eles, a ação segue sem dado
    const outcomes = sanitizeOutcomes(result.outcomes, limits);
    const test = outcomes && sanitizeTest(result.test, nodeContext.npcsPresentes || []);

    const sceneActionId = actions.some(a => a.available && a.id === result.sceneActionId) ? result.sceneActionId : null;
    // O que foi achado tem de existir na cena, e a narração acompanha. Ação da cena já tem o resultado escrito.
    const written = { acao: sanitizeConsequences(result, limits), ...(test ? outcomes : {}) };
    const { acao, ...checkedOutcomes } = sceneActionId
      ? { acao: { ...written.acao, itemFound: null, itemInfo: null, itemUsed: null, itemLost: null, npcFacts: {} } }
      : await enforceFoundItems(written, {
      listed: (nodeContext.freeActionContext?.hiddenItems || []).map(listedName),
      owned: Array.isArray(inventory) ? inventory : [],
      foundHere,
      improvise,
      keys: !fleeing,
      location: String(nodeContext.location ?? ''),
    }, { action, generate: (prompt, system) => callGemini(prompt, customKey, system, { temperature: 0.2 }) });

    // Validate and sanitize the response
    const sanitizedResult = {
      approved: !!result.approved,
      ...acao,
      test: sceneActionId ? null : test,
      outcomes: test && !sceneActionId ? checkedOutcomes : null,
      // Achou ou usou alguma coisa: não foi só puxar conversa, e o resultado precisa valer
      talkTo: Array.isArray(result.talkTo) && !acao.itemFound && !acao.itemUsed
        ? result.talkTo.filter((id, i, all) => typeof id === 'string' && (nodeContext.npcsPresentes || []).includes(id) && all.indexOf(id) === i).slice(0, 4)
        : [],
      sceneActionId,
    };

    res.json(sanitizedResult);
  } catch (err) {
    console.error('Free action error:', err);
    
    res.json({
      approved: false,
      narrative: 'Um zumbido estático preenche seus ouvidos por um instante. Você balança a cabeça — deve ter sido impressão. Tente algo diferente.',
      sanityCost: 2,
      staminaCost: 0,
      itemFound: null,
      itemLost: null,
      hiddenPathFound: null,
      vazioPerturba: false,
    });
  }
});

module.exports = router;
module.exports.callGemini = callGemini;
module.exports.sanitizeNpcFacts = sanitizeNpcFacts;
module.exports.npcMemoryBlock = npcMemoryBlock;

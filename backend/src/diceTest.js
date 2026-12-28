/**
 * Testes de dado propostos pela IA: ela escolhe atributo e risco e escreve os desfechos;
 * o jogo rola o d20 e aplica só o que o dado deu. Aqui ficam o texto das regras e a validação.
 */
const STATS = ['strength', 'agility', 'intelligence', 'charisma'];
const RISK_DC = { arriscado: 12, dificil: 16, desesperador: 20 };
const TIERS = ['sucesso', 'preco', 'falha', 'apagado'];

/** O número apagado sempre custa sanidade, e conseguir com preço sempre custa alguma coisa. */
const MIN_ERASED_SANITY = 5;
const MIN_PRICE_STAMINA = 5;

const clampInt = (value, min, max) => Math.min(Math.max(Math.trunc(Number(value)) || 0, min), max);
const textOrNull = value => (typeof value === 'string' && value.trim() ? value.trim() : null);

/** Aceita "difícil" ou "dificil"; qualquer outra coisa não é um risco conhecido. */
function dcOf(risk) {
  if (typeof risk !== 'string') return null;
  const key = risk.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  return Object.hasOwn(RISK_DC, key) ? RISK_DC[key] : null;
}

/** { stat, dc, who } válido, ou null se a IA não pediu (ou pediu errado) um teste. */
function sanitizeTest(raw, presentIds) {
  if (!raw || typeof raw !== 'object') return null;
  const dc = dcOf(raw.risk);
  if (!STATS.includes(raw.stat) || dc === null) return null;
  return { stat: raw.stat, dc, who: presentIds.includes(raw.who) ? raw.who : null };
}

/** Só ids que podiam estar ali, sem repetir. */
const knownIds = (raw, allowed) => (Array.isArray(raw) ? allowed.filter(id => raw.includes(id)) : []);

/** O que uma ação pode mudar no jogo, com limites. Serve para a ação sem teste e para cada desfecho. */
function sanitizeConsequences(raw, { maxHpDamage, sanitizeFacts, callable = [], refusing = [], guests = [] }) {
  return {
    narrative: textOrNull(raw?.narrative) ?? 'Nada acontece.',
    sanityCost: clampInt(raw?.sanityCost, 0, 20),
    staminaCost: clampInt(raw?.staminaCost, 0, 30),
    hpDamage: clampInt(raw?.hpDamage, 0, maxHpDamage),
    itemFound: textOrNull(raw?.itemFound),
    itemInfo: raw?.itemInfo ?? null, // conferido em foundItems.js
    itemUsed: textOrNull(raw?.itemUsed),
    itemLost: textOrNull(raw?.itemLost),
    hiddenPathFound: textOrNull(raw?.hiddenPathFound),
    vazioPerturba: raw?.vazioPerturba === true,
    npcFacts: sanitizeFacts(raw?.npcFacts),
    arrived: knownIds(raw?.arrived, callable),
    // Quem não vem de primeira conta como recusa mesmo se a IA errar o campo
    refused: knownIds([].concat(raw?.refused ?? [], raw?.arrived ?? []), refusing),
    left: knownIds(raw?.left, guests),
  };
}

function enforceTier(tier, result) {
  if (tier === 'sucesso') return result;
  if (tier === 'preco') {
    const paid = result.sanityCost || result.staminaCost || result.hpDamage || result.itemLost;
    return paid ? result : { ...result, staminaCost: MIN_PRICE_STAMINA };
  }
  const failed = { ...result, itemFound: null, itemInfo: null, itemUsed: null, hiddenPathFound: null };
  return tier === 'falha' ? failed
    : { ...failed, sanityCost: Math.max(failed.sanityCost, MIN_ERASED_SANITY), vazioPerturba: true };
}

/** Os quatro desfechos, ou null se faltar o texto de algum (aí a ação vale sem teste). */
function sanitizeOutcomes(raw, options) {
  if (!raw || typeof raw !== 'object' || !TIERS.every(t => textOrNull(raw[t]?.narrative))) return null;
  return Object.fromEntries(TIERS.map(t => [t, enforceTier(t, sanitizeConsequences(raw[t], options))]));
}

const FREE_ACTION_RULES = `[TESTE DE DADO]
Você NÃO decide se uma ação arriscada dá certo: um d20 decide. Quando a ação do jogador é possível mas pode dar errado com consequência (esforço físico, pressa, furtividade, mexer em algo delicado, decifrar algo difícil, mentir, convencer ou intimidar alguém), preencha "test" e "outcomes".
- "test.stat": "strength" (força), "agility" (agilidade, furtividade, mãos), "intelligence" (notar, deduzir, lembrar) ou "charisma" (mentir, convencer, intimidar).
- "test.risk": "arriscado", "dificil" ou "desesperador". Item certo na mão, boa ideia ou preparo baixam o risco; pressa, escuro e improviso aumentam.
- "test.who": id do companheiro presente, SÓ se o jogador pediu que ele faça a ação; senão null (o próprio jogador age).
- "outcomes": escreva os QUATRO desfechos, cada um com 1 ou 2 frases curtas (até 35 palavras) e suas próprias consequências:
  - "sucesso": consegue o que queria.
  - "preco": consegue, mas paga (fôlego, sanidade, item ou, em perigo, vida). O texto mostra o preço.
  - "falha": não consegue e a situação fica pior ou mais apertada, sem travar a história. Nunca ganha item nem caminho.
  - "apagado": pior que falhar. Algo deixa de existir: um som, uma lembrança, o motivo da ação. Sem gritos nem monstros. Não ganha nada.
- Com teste, "narrative" na raiz é UMA frase curta só com a tentativa, sem o resultado, e os custos da raiz ficam em 0.
- Itens achados (só os que existem na cena), caminhos, custos, "arrived", "refused", "left" e "npcFacts" vão dentro do desfecho certo.
NÃO peça teste (deixe "test" e "outcomes" como null) para ação trivial ou sem risco, gesto de carinho, conversa, ação impossível ou proibida, ou ação da cena (sceneActionId): aí vale o resto do JSON, como sempre.`;

const FREE_ACTION_SCHEMA = `  "test": { "stat": "strength|agility|intelligence|charisma", "risk": "arriscado|dificil|desesperador", "who": "id do companheiro que age, ou null" } ou null,
  "outcomes": {
    "sucesso": { "narrative": "...", "sanityCost": 0, "staminaCost": 0, "hpDamage": 0, "itemFound": null, "itemInfo": null, "itemUsed": null, "itemLost": null, "hiddenPathFound": null, "arrived": [], "refused": [], "left": [], "npcFacts": {}, "vazioPerturba": false },
    "preco": { mesmos campos }, "falha": { mesmos campos }, "apagado": { mesmos campos }
  } ou null,`;

// ---------- Conversas ----------

const TALK_KINDS = ['mentir', 'convencer', 'intimidar'];

const TALK_RULES = `[TESTE DE CARISMA]
Falar é livre. Mas, se NESTA fala o jogador tenta MENTIR, CONVENCER alguém a algo que a pessoa não quer, ou INTIMIDAR, você não decide se funciona: um dado decide.
- Se não houver "RESULTADO DO DADO" no contexto e a fala for uma dessas tentativas, preencha "test" com "kind" ("mentir", "convencer" ou "intimidar") e "risk" ("arriscado", "dificil" ou "desesperador"), e deixe "replies" como lista vazia: ninguém responde antes do dado. Use a relação para o risco: confiança alta facilita convencer; quem conhece bem o jogador percebe mentira com mais facilidade.
- Se houver "RESULTADO DO DADO", siga-o à risca, responda normalmente e deixe "test" como null.
- Pedido simples, opinião, piada, carinho, desabafo e pergunta NÃO são teste. Na dúvida, não peça.`;

const TALK_TIER_TEXT = {
  sucesso: 'FUNCIONOU. O personagem acredita, cede ou recua, do jeito dele.',
  preco: 'FUNCIONOU COM UM PREÇO. Ele aceita, mas desconfia, cobra algo ou guarda mágoa (reflita em relChanges).',
  falha: 'NÃO FUNCIONOU. Ele percebe, recusa ou enfrenta, e a relação sente (reflita em relChanges).',
  apagado: 'O JOGADOR PERDEU O FIO: no meio da frase a palavra que importava deixou de existir para ele. Os personagens notam algo errado nele e se assustam ou se preocupam. A tentativa não funcionou.',
};

function sanitizeTalkTest(raw) {
  if (!raw || typeof raw !== 'object' || !TALK_KINDS.includes(raw.kind)) return null;
  const dc = dcOf(raw.risk);
  return dc === null ? null : { kind: raw.kind, dc };
}

/** Texto para o prompt quando o jogador já rolou, ou null. */
function talkResultText(diceResult) {
  const kind = TALK_KINDS.includes(diceResult?.kind) ? diceResult.kind : null;
  const text = typeof diceResult?.tier === 'string' && Object.hasOwn(TALK_TIER_TEXT, diceResult.tier) ? TALK_TIER_TEXT[diceResult.tier] : null;
  return kind && text ? `RESULTADO DO DADO (o jogador tentou ${kind}): ${text}` : null;
}

module.exports = {
  FREE_ACTION_RULES, FREE_ACTION_SCHEMA, TALK_RULES, TIERS,
  sanitizeTest, sanitizeConsequences, sanitizeOutcomes, sanitizeTalkTest, talkResultText,
};

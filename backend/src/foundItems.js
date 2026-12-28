/**
 * O que o jogador pode achar numa ação livre: o que está escrito na cena, dinheiro, consumíveis com efeito
 * e chaves que abrem algo ali mesmo.
 * A IA sugere; quem decide é este arquivo. Item barrado some também da narração e das lembranças dos personagens.
 */
const REPAIR_TIMEOUT_MS = 9000;
const NOTHING_TEXT = 'Você procura com calma, mas não encontra nada que valha a pena levar.';
const STOP_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'um', 'uma', 'uns', 'umas', 'o', 'a', 'os', 'as', 'com', 'e', 'em', 'no', 'na', 'para']);

const plain = text => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const wordsOf = text => (plain(text).match(/[a-z0-9]+/g) ?? []).filter(w => !STOP_WORDS.has(w));

/** Coisas que prometem uma função na história. Barram mesmo junto de comida ou dinheiro ("chave da lata de biscoito"). */
const STORY_THINGS = /\b(chaves?|chaveiros?|cadeados?|fechaduras?|mapas?|cartas?|bilhetes?|cadernos?|diarios?|livros?|documentos?|fotos?|fotografias?|fitas?|gravador\w*|radios?|amuletos?|medalh\w*|colar\w*|an(?:el|eis)|reliquias?|simbolos?|runas?|ritua\w*|armas?|revolver\w*|pistolas?|facas?|canivetes?|municao|municoes|calibre|baseados?|baseadinho|maconha|cartuchos?|pilhas?|baterias?|lanternas?|fichas?|passage(?:m|ns)|antig[oa]s?|estranh[oa]s?|misterios\w*|gravad[oa]s?|ouro)\b/;
/** Coisas que não se comem nem curam, mesmo que a IA diga que sim. */
const OBJECTS = /\b(martelos?|cordas?|alicates?|serras?|serrotes?|machados?|pregos?|parafusos?|barras? de ferro|pe de cabra|ferramentas?|isqueiros?|relogios?|oculos|roupas?|camis\w+|jaquetas?|sapatos?|cadeiras?|garrafas? vazias?|pedras?|telefones?|bonec[oa]s?|brinquedos?)\b/;
/** O Real só nasce em julho de 1994; "cruzeiros reais" é a moeda da época. */
const FUTURE_MONEY = /(?<!cruzeiros? )\brea(?:l|is)\b/;
const MONEY = /\b(dinheiro|trocados?|troco|moedas?|cruzeiros?|cedulas?)\b|\bnotas? (?:de (?:\d|cem|mil|cinquenta|quinhentos)|amassadas?)/;
const CONSUMABLE = /\b(comida|lanches?|pao|paes|bolachas?|biscoitos?|salgad\w+|coxinhas?|pastel|pasteis|chocolates?|bombo(?:m|ns)|pacocas?|chicletes?|pirulitos?|amendoi(?:m|ns)|frutas?|bananas?|macas?|laranjas?|sanduiches?|misto quente|miojos?|marmitas?|pizza|bolos?|cafe|cafezinho|goiabada|rapadura|remedios?|pomada|mert?h?iolate|band-?aid|agua|refrigerantes?|guarana|sucos?|leite|cha|cervejas?|pinga|cachaca|cigarros?|fosforos?|velas?|aspirinas?|comprimidos?|analgesicos?|curativos?|esparadrapo|gazes?|algodao|sabonetes?|papel higienico|guardanapos?|lencos? de papel)\b|\bbalas? de (?:cafe|hortela|menta|goma|leite|mel|coco)\b/;

const isMoney = text => MONEY.test(text) && !FUTURE_MONEY.test(text);

const EFFECTS = ['folego', 'vida', 'sanidade'];
const MAX_TEXT_CHARS = 180;
/** Chave e parecidos só valem com destino certo, e o destino é aqui. */
const KEY_THING = /\b(chaves?|manivelas?|macanetas?|puxador\w*)\b/;
const ELSEWHERE = /\b(botucatu|vila|tia|maria|posto|rodoviaria|delegacia|outro lugar|outra casa|desconhecid\w*|algum\w*|algo)\b/;

const shortText = value => (typeof value === 'string' && value.trim() ? value.trim().slice(0, MAX_TEXT_CHARS) : undefined);

/** Informações de um item fora da lista da cena, ou null se ele não pode existir. */
function improvisedInfo(name, raw, narrative, { improvise, keys, location = '' }) {
  const text = plain(name);
  const description = shortText(raw?.description);
  if (KEY_THING.test(text)) {
    const opens = shortText(raw?.opens);
    const far = opens && ELSEWHERE.exec(plain(opens))?.[0];
    if (!keys || !opens || (far && !wordsOf(location).includes(far))) return null;
    // O jogador precisa saber o que ela abre: pelo nome ou pela narração
    const told = wordsOf(`${name} ${narrative}`);
    return wordsOf(opens).some(w => told.includes(w)) ? { kind: 'chave', opens, description } : null;
  }
  if (!improvise || STORY_THINGS.test(text) || OBJECTS.test(text) || FUTURE_MONEY.test(text)) return null;
  if (isMoney(text)) return { kind: 'dinheiro', description };
  const effect = EFFECTS.includes(raw?.effect) ? raw.effect : undefined;
  const consumable = CONSUMABLE.test(text) || (raw?.kind === 'consumivel' && effect);
  return consumable ? { kind: 'consumivel', effect, description, useText: shortText(raw?.useText) } : null;
}

/** "Canivete suíço (no fundo da gaveta)" -> "Canivete suíço" */
const listedName = entry => String(entry).split(' (')[0].trim();

const singular = word => word.replace(/s$/, '');

/** O nome da lista a que a IA se referiu, mesmo com uma palavra a mais ou a menos. */
function listedMatch(name, listed) {
  const said = wordsOf(name).map(singular);
  if (!said.length) return null;
  const matches = item => {
    const words = wordsOf(item).map(singular);
    // "Café" não é "Balas de café": a coisa em si, a primeira palavra, tem de ser a mesma
    if (words[0] !== said[0]) return false;
    return said.every(w => words.includes(w)) || words.every(w => said.includes(w));
  };
  return listed.find(item => plain(item) === plain(name)) ?? listed.find(matches) ?? null;
}

/**
 * Decide um item que a IA diz que o jogador achou.
 * `item` e `info`: o que entra na mochila; `blocked`: o que não pode existir e não pode aparecer na narração.
 */
function resolveFound(name, rules, { info = null, narrative = '' } = {}) {
  const nothing = { item: null, info: null, blocked: null };
  if (!name) return nothing;
  // Já é dele: a narração está certa, só não há nada novo para guardar
  if (listedMatch(name, rules.owned ?? [])) return nothing;
  const known = listedMatch(name, rules.listed);
  if (known) return { ...nothing, item: known };
  const again = (rules.foundHere ?? []).some(n => plain(n) === plain(name));
  const improvised = again ? null : improvisedInfo(name, info, narrative, rules);
  return improvised ? { ...nothing, item: name.trim(), info: improvised } : { ...nothing, blocked: name.trim() };
}

/** Verbos de quem fica com alguma coisa: se a IA narra isso sem dizer qual item, vale conferir. */
const TAKES = /\b(encontra\w*|acha|acham|achou|achando|pega|pegam|pegou|guarda|guardou|embolsa\w*|recolhe\w*|descobre\w*)\b/;

/** As palavras que dizem que coisa é: a primeira e as que têm cara de pista ("Pequeno mapa" -> pequeno, mapa). */
const nounsOf = name => wordsOf(name).filter((w, i) => i === 0 || STORY_THINGS.test(w) || KEY_THING.test(w) || OBJECTS.test(w)).map(singular);
const mentions = (text, name) => wordsOf(text).some(w => nounsOf(name).includes(singular(w)));

/** O texto ainda fala do item inventado? Dizer que não há nenhum ("não há chave ali") pode. */
function stillClaims(text, blocked) {
  const denied = new RegExp(`\\b(?:nao (?:ha|tem|existe|encontra|acha|ve)|nenhuma?|nem|sem) (?:[a-z]+ ){0,2}(?:${nounsOf(blocked).join('|')})s?\\b`, 'g');
  return mentions(plain(text).replace(denied, ' '), blocked);
}

const REPAIR_PROMPT = `Você revisa a narração de um RPG de texto no Brasil de 1994. O jogador só fica com os itens que o jogo confirmou. Corrija cada texto para que ele NÃO diga nem sugira que o jogador achou, viu, pegou ou guardou um objeto que não foi confirmado.
- Em "PROIBIDO" está o objeto inventado: ele não existe. Tire-o por completo e não ponha outro no lugar; o jogador simplesmente não encontra nada de útil ali.
- Mantenha o resto: tom, tempo verbal, pessoa, falas, tamanho parecido e o preço que o jogador pagou.
- Texto sem esse problema volta IGUAL, letra por letra. Pegar ou usar algo que já é do jogador, que é do cenário e fica no cenário, ou que está nas mãos de outra pessoa não é problema.
Responda só com JSON, com as mesmas chaves que recebeu: { "chave": "texto" }`;

function repairPrompt(parts, { action, owned }) {
  const block = ([key, p]) => `[${key}]\nCONFIRMADO: ${p.item ?? 'nenhum item'}\nPROIBIDO: ${p.blocked ?? 'nada em especial'}\nTEXTO: ${p.narrative}`;
  return `AÇÃO DO JOGADOR: "${action}"\nJÁ É DO JOGADOR: ${owned.join(', ') || 'nada'}\n\n${Object.entries(parts).map(block).join('\n\n')}`;
}

/** Pede a correção dos textos; sem resposta boa a tempo, devolve {} e cada texto cai na regra de reserva. */
async function askRepair(parts, context, generate) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('demorou demais')), REPAIR_TIMEOUT_MS); });
  try {
    const answer = JSON.parse(await Promise.race([generate(repairPrompt(parts, context), REPAIR_PROMPT), late]));
    return answer && typeof answer === 'object' ? answer : {};
  } catch (err) {
    console.warn('[itens] correção da narração falhou:', err.message);
    return {};
  } finally {
    clearTimeout(timer);
  }
}

const withoutFactsAbout = (facts, blocked) => Object.fromEntries(
  Object.entries(facts ?? {}).map(([id, list]) => [id, list.filter(f => !mentions(f, blocked))]).filter(([, list]) => list.length),
);

/**
 * Aplica a regra a um conjunto de resultados ({ chave: { narrative, itemFound, npcFacts } }) e devolve novos,
 * com o item decidido e a narração de acordo com ele.
 */
async function enforceFoundItems(results, rules, { action, generate }) {
  const checked = Object.fromEntries(Object.entries(results).map(([key, r]) => {
    const { item, info, blocked } = resolveFound(r.itemFound, rules, { info: r.itemInfo, narrative: r.narrative });
    return [key, { result: r, item, info, blocked, narrative: r.narrative }];
  }));
  const suspects = Object.fromEntries(Object.entries(checked).filter(([, c]) => c.blocked || (!c.item && !c.result.itemFound && TAKES.test(plain(c.narrative)))));
  const fixed = Object.keys(suspects).length ? await askRepair(suspects, { action, owned: rules.owned ?? [] }, generate) : {};

  return Object.fromEntries(Object.entries(checked).map(([key, c]) => {
    const itemUsed = c.result.itemUsed ? listedMatch(c.result.itemUsed, [...(rules.owned ?? []), ...(c.item ? [c.item] : [])]) : null;
    const base = { ...c.result, itemFound: c.item, itemInfo: c.info, itemUsed };
    if (!suspects[key]) return [key, base];
    const text = typeof fixed[key] === 'string' && fixed[key].trim() ? fixed[key].trim() : null;
    if (!c.blocked) return [key, { ...base, narrative: text ?? c.narrative }];
    console.log(`[itens] barrado: ${c.blocked}`);
    const candidate = text ?? c.narrative;
    return [key, {
      ...base,
      narrative: stillClaims(candidate, c.blocked) || !text ? NOTHING_TEXT : text,
      npcFacts: withoutFactsAbout(c.result.npcFacts, c.blocked),
    }];
  }));
}

const FOUND_ITEM_RULES = `8. ITENS: o que está em "Itens que dá para encontrar aqui" tem prioridade. Fora da lista, o jogo só aceita três tipos, e só se combinarem com o lugar e a busca fizer sentido; preencha "itemInfo":
   - "consumivel": comida, bebida, remédio, algo que se gasta e ajuda. "effect" diz o que recupera: "folego" (comida, bebida), "vida" (curativo, remédio) ou "sanidade" (o que conforta). "description": uma frase concreta sobre o objeto. "useText": uma ou duas frases, na segunda pessoa, do jogador usando. NUNCA escreva números: o jogo decide quanto recupera.
   - "dinheiro": trocado da época (cruzeiros reais), pouco. O Real ainda não existe.
   - "chave": só se abrir algo NESTE lugar que o jogador possa abrir agora (dispensa, armário, gaveta). "opens" diz o quê, e a narrativa deixa isso claro. Chave que não se sabe o que abre é proibida.
   NUNCA invente mapa, carta, bilhete, foto, arma, ferramenta, joia ou objeto curioso com cara de pista: o jogo recusa. Se "Achados fora da lista" diz que não são permitidos, ou se não há nada ali, narre a busca e diga com clareza que não achou nada de útil. O que uma chave revela segue esta mesma regra.
   Em "itemFound" use só o nome antes dos parênteses (ex.: "Canivete suíço"). Fora da lista, dê um nome concreto ("Nota de 500 cruzeiros", "Pão amanhecido"), nunca "Dinheiro" ou "Comida", e a narrativa conta o achado. Ao usar uma chave, a narrativa conta que abriu e o que se vê lá dentro. Se a ação consome um item do inventário ou abre algo com a chave certa, ponha o nome dele em "itemUsed" (não em "itemLost"). Em "itemLost" use o nome exato como aparece no inventário.
9. RIGOR MECÂNICO (IMPORTANTE): Se a sua narrativa diz que o jogador pegou ou ganhou um item permitido, VOCÊ DEVE OBRIGATORIAMENTE preencher "itemFound" com o nome dele; se "itemFound" é null, a narrativa não pode dizer que ele achou alguma coisa.`;

module.exports = { FOUND_ITEM_RULES, NOTHING_TEXT, enforceFoundItems, listedName, resolveFound, stillClaims };

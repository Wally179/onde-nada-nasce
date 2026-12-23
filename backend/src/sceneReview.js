// Revisão da cena: depois de uma ação livre ou conversa, a IA diz o que já foi conseguido
// e quais opções perderam o sentido ou precisam de outras palavras. Toda mudança precisa citar o trecho que a
// justifica, e a citação é conferida aqui: sem prova, a cena fica como está.
// Uma citação verdadeira não garante que a mudança venha dela, então tudo ainda passa por uma segunda leitura
// (CHECK_PROMPT), que barra texto inventado, texto que desmente os botões da tela e botão tirado sem motivo.

const MAX_ITEMS = 10;
const MAX_LINES = 20;
const MAX_LINE_CHARS = 700;
const MAX_CONTEXT_CHARS = 4000;
const MAX_OPTION_CHARS = 140;
const MAX_NOW_CHARS = 260;
const MIN_QUOTE_CHARS = 8;

const REVIEW_PROMPT = `Você é o revisor de continuidade de "Onde Nada Nasce", um RPG de texto de horror psicológico no Brasil de 1994. O jogador acabou de fazer algo. Confira se os botões de opção e a descrição da cena ainda fazem sentido com o que JÁ ACONTECEU e responda só com JSON. O normal é quase nada mudar.

1. "goals": ids dos objetivos em aberto que o jogador JÁ CONSEGUIU, não importa quem fez nem por qual caminho (se o objetivo é observar alguém e o próprio jogador observou, está conseguido). Tentar, planejar, perguntar ou falhar no dado não conta.
2. "options": só as opções que precisam mudar; as que continuam valendo NÃO entram. Para cada uma:
   - "verdict": "feito" (exatamente o que ela oferece já foi feito ou conseguido, mesmo por outra pessoa), "impossivel" (quem ou o que ela usa não está mais ali) ou "texto_errado" (ainda dá para fazer, mas alguma palavra dela virou mentira).
   - "proof": trecho copiado LETRA POR LETRA da narração recente ou da conversa que prova isso.
   - "text": só para "texto_errado": a mesma ação, a mesma pessoa, o mesmo alvo e o mesmo rumo, trocando só o que virou mentira. Infinitivo, curto. Senão null.
   Uma ação parecida ou relacionada NÃO torna a opção "feita": observar alguém não é fazer perguntas a ele; perder um objeto não impede de falar dele. Ação que FALHOU deixa a opção valendo.
3. "outdated": trecho copiado LETRA POR LETRA da descrição da cena que virou mentira, ou null. Algo que apenas continua igual, clima, gesto ou sentimento não conta.
4. "now": só com "outdated": UMA frase curta, na voz do narrador (segunda pessoa, presente, sóbria), que corrige aquele trecho sem inventar acontecimento, item nem pista. Senão null.
5. "nowProof": só com "now": trecho copiado LETRA POR LETRA da narração recente ou da conversa que diz a mesma coisa que "now". Senão null.

Texto e botões precisam concordar: se algo de que uma opção fala acabou, sumiu ou mudou na narração, essa opção também entra em "options". Uma coisa não implica outra: alguém ir embora não acaba com uma fila, não abre uma porta e não resolve outro problema.

Formato: { "goals": [], "options": [ { "id": "", "verdict": "", "proof": "", "text": null } ], "outdated": null, "now": null, "nowProof": null }`;

const CHECK_PROMPT = `Você confere mudanças na tela de um RPG de texto. Outra pessoa escreveu FRASES NOVAS e quer tirar botões a partir do que aconteceu. Seja desconfiado: na dúvida, reprove. Responda só com JSON.

Para cada frase nova:
- "invented": o que ela afirma e que NÃO está dito no que aconteceu nem na cena (consequência suposta também é invenção: "o cambista saiu" não diz que a fila acabou). null se nada.
- "contradicts": id de um botão da tela que deixa de fazer sentido se a frase for verdade (frase diz que a porta abriu e o botão é arrombar a porta), ou que a desmente. Não conte o próprio botão que ela reescreve. null se nenhum.
- "ok": true só se os dois forem null.

Para cada botão que vai sumir:
- "why": em poucas palavras, a situação daquela ação agora.
- "stillPossible": true se o jogador ainda pode querer fazer exatamente isso agora; false se não faz mais sentido. Só é false se aquela ação mesma já foi feita (por qualquer pessoa), se o resultado dela já foi obtido, ou se a pessoa ou a coisa de que ela depende não está mais ali. Resolver outro problema não conta, e uma resposta estranha de alguém é motivo para insistir, não para parar.

Formato: { "checks": [ { "id": "", "invented": null, "contradicts": null, "ok": true } ], "removed": [ { "id": "", "why": "", "stillPossible": true } ] }`;

const textOrNull = (value, max) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null);
const linesOf = raw => (Array.isArray(raw) ? raw : []).filter(l => typeof l === 'string' && l.trim()).slice(-MAX_LINES).map(l => l.slice(0, MAX_LINE_CHARS));

/** Só itens com id e texto. */
function normalizeItems(raw) {
  return (Array.isArray(raw) ? raw : [])
    .filter(i => i && typeof i.id === 'string' && textOrNull(i.text, MAX_LINE_CHARS))
    .slice(0, MAX_ITEMS)
    .map(i => ({ id: i.id, text: textOrNull(i.text, MAX_LINE_CHARS), leaves: i.leaves === true }));
}

function reviewPrompt(body, goals, options) {
  const conversation = linesOf(body.conversation);
  return `DESCRIÇÃO DA CENA:
${textOrNull(body.description, MAX_CONTEXT_CHARS) ?? '(sem descrição)'}

REGRAS DA CENA: ${textOrNull(body.constraints, MAX_CONTEXT_CHARS) ?? 'nenhuma'}

ESTADO DO MUNDO:
${textOrNull(body.worldSummary, MAX_CONTEXT_CHARS) ?? 'Sem registros.'}

NARRAÇÃO RECENTE (da mais antiga para a mais nova; "> " é o que o jogador fez):
${linesOf(body.recentLog).join('\n')}
${conversation.length ? `\nCONVERSA QUE ACABOU DE TERMINAR:\n${conversation.join('\n')}\n` : ''}
OBJETIVOS EM ABERTO: ${goals.map(g => `[${g.id}] ${g.text}`).join('; ') || 'nenhum'}

OPÇÕES NA TELA:
${options.map(o => `[${o.id}] ${o.text}${o.leaves ? ' (SAI DA CENA)' : ''}`).join('\n') || 'nenhuma'}`;
}

const plain = text => text.toLowerCase().replace(/["'“”‘’]/g, '').replace(/\s+/g, ' ').trim();

/** A citação existe mesmo no texto? Curta demais não prova nada. */
function quotes(quote, source) {
  const q = typeof quote === 'string' ? plain(quote) : '';
  return q.length >= MIN_QUOTE_CHARS && plain(source).includes(q);
}

/** De onde as provas podem sair. */
const evidenceOf = body => ({
  failed: body.failed === true,
  happened: [...linesOf(body.recentLog), ...linesOf(body.conversation)].join('\n'),
  description: textOrNull(body.description, MAX_CONTEXT_CHARS) ?? '',
});

/** Só mexe no que estava na tela e com prova; qualquer coisa malformada vira "não mexer". */
function sanitizeReview(raw, { goals, options, failed = false, happened = '', description = '' }) {
  // Quem falhou não conseguiu nada, diga a IA o que disser
  const achieved = !failed && Array.isArray(raw?.goals) ? goals.map(g => g.id).filter(id => raw.goals.includes(id)) : [];
  const remove = [];
  const rewrite = {};
  for (const change of Array.isArray(raw?.options) ? raw.options : []) {
    const option = options.find(o => o.id === change?.id);
    if (!option || !quotes(change.proof, happened)) continue;
    // Uma saída da cena só some se for impossível: ela ainda leva a história adiante
    if (change.verdict === 'impossivel' || (change.verdict === 'feito' && !failed && !option.leaves)) remove.push(option.id);
    const text = change.verdict === 'texto_errado' ? textOrNull(change.text, MAX_LINE_CHARS) : null;
    if (text && text.length <= MAX_OPTION_CHARS && text !== option.text) rewrite[option.id] = text;
  }
  // Objetivo conseguido já tem o texto escrito na cena; e o que falhou não muda a cena
  const canDescribe = !failed && !achieved.length && quotes(raw?.outdated, description) && quotes(raw?.nowProof, happened);
  return { goals: achieved, remove, rewrite, now: canDescribe ? textOrNull(raw?.now, MAX_NOW_CHARS) : null };
}

const NOW_ID = 'cena';

/** Os textos que a revisão quer pôr na tela. */
const newTexts = review => [
  ...(review.now ? [{ id: NOW_ID, text: review.now }] : []),
  ...Object.entries(review.rewrite).map(([id, text]) => ({ id, text })),
];

/** O pedido da segunda leitura, ou null se não há nada a conferir. */
function checkPrompt(body, options, review) {
  const texts = newTexts(review);
  if (!texts.length && !review.remove.length) return null;
  const onScreen = options.filter(o => !review.remove.includes(o.id)).map(o => `[${o.id}] ${review.rewrite[o.id] ?? o.text}`);
  const { happened, description } = evidenceOf(body);
  return `CENA:
${description || '(sem descrição)'}

REGRAS DA CENA: ${textOrNull(body.constraints, MAX_CONTEXT_CHARS) ?? 'nenhuma'}

O QUE ACONTECEU:
${happened}

BOTÕES NA TELA:
${onScreen.join('\n') || 'nenhum'}

FRASES NOVAS:
${texts.map(t => (t.id === NOW_ID ? `[${t.id}] ${t.text}` : `[${t.id}] botão reescrito, antes era "${options.find(o => o.id === t.id)?.text}": ${t.text}`)).join('\n') || 'nenhuma'}

BOTÕES QUE VÃO SUMIR:
${options.filter(o => review.remove.includes(o.id)).map(o => `[${o.id}] ${o.text}`).join('\n') || 'nenhum'}`;
}

/** Só fica a mudança que a segunda leitura aprovou; sem resposta, nenhuma. */
function applyCheck(review, raw) {
  const checks = Array.isArray(raw?.checks) ? raw.checks : [];
  const removed = Array.isArray(raw?.removed) ? raw.removed : [];
  const approved = id => checks.some(c => c?.id === id && c.ok === true && !c.invented && !c.contradicts);
  const remove = review.remove.filter(id => removed.some(r => r?.id === id && r.stillPossible === false));
  // Se um botão contestado fica, a frase que veio da mesma leitura também não entra: texto e botões precisam concordar
  const agreed = remove.length === review.remove.length;
  return {
    ...review,
    remove,
    rewrite: Object.fromEntries(Object.entries(review.rewrite).filter(([id]) => approved(id))),
    now: agreed && review.now && approved(NOW_ID) ? review.now : null,
  };
}

module.exports = { CHECK_PROMPT, REVIEW_PROMPT, applyCheck, checkPrompt, evidenceOf, normalizeItems, reviewPrompt, sanitizeReview };

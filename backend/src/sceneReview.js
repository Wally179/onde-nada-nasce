// Revisão da cena: depois de uma escolha, ação livre ou conversa, a IA diz o que já foi conseguido
// e quais opções perderam o sentido ou precisam de outras palavras. Toda mudança precisa citar o trecho que a
// justifica, e a citação é conferida aqui: sem prova, a cena fica como está.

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

Formato: { "goals": [], "options": [ { "id": "", "verdict": "", "proof": "", "text": null } ], "outdated": null, "now": null }`;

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
  const now = !failed && !achieved.length && quotes(raw?.outdated, description) ? textOrNull(raw?.now, MAX_NOW_CHARS) : null;
  return { goals: achieved, remove, rewrite, now };
}

module.exports = { REVIEW_PROMPT, evidenceOf, normalizeItems, reviewPrompt, sanitizeReview };

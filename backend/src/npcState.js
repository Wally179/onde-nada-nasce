// Personagens que agem de um jeito na cena até alguém tocar num assunto (o "gatilho") que os quebra.
// A cena manda o comportamento atual e o gatilho; a IA só diz se o gatilho aconteceu, e o jogo narra o resto.

const MAX_STATE_CHARS = 1200;

const BREAK_RULES = `GATILHO: alguns personagens têm um ESTADO NESTA CENA, que vale acima da ficha, e um GATILHO.
- Se a fala do JOGADOR aciona claramente o gatilho (dizendo ou mostrando algo que está no inventário dele), coloque o id do personagem em "broke". Isso é conversa, não ação nem teste: "actionIntent" e "test" ficam null. NÃO escreva fala para quem quebrou (o jogo já narra a reação dele); os outros personagens podem reagir ao que viram, em uma frase.
- Na dúvida, o gatilho NÃO aconteceu: "broke" fica vazio e ele age como o estado manda.
- Os outros personagens nunca tocam no assunto do gatilho antes do jogador, e o personagem nunca dá pista de que o gatilho existe.`;

const textOrNull = v => (typeof v === 'string' && v.trim() ? v.trim().slice(0, MAX_STATE_CHARS) : null);

/** Só estados válidos, de quem está na conversa. */
function normalizeStates(raw, npcIds) {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(npcIds
    .map(id => [id, { behavior: textOrNull(raw[id]?.behavior), trigger: textOrNull(raw[id]?.trigger) }])
    .filter(([, s]) => s.behavior));
}

function sceneStateText(state) {
  if (!state) return '';
  const trigger = state.trigger ? `GATILHO (o que o quebra): ${state.trigger}\n` : '';
  return `ESTADO NESTA CENA: ${state.behavior}\n${trigger}`;
}

/** Só quebra quem está na conversa e ainda tem gatilho. */
function sanitizeBroke(raw, states) {
  if (!Array.isArray(raw)) return [];
  return Object.keys(states).filter(id => states[id].trigger && raw.includes(id));
}

module.exports = { BREAK_RULES, normalizeStates, sceneStateText, sanitizeBroke };

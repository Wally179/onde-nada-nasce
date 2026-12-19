// Monta o bloco de memória de um personagem para os prompts da IA (conversa e ação livre).

const MAX_RECENT_MESSAGES = 24;
const MAX_FACTS_IN_PROMPT = 60;

function historyLine(m, names) {
  if (m.role === 'event') return `(ACONTECEU NA FRENTE DELE) ${m.content}`;
  return `${m.role === 'npc' ? (names[m.speaker] || m.speaker || 'NPC') : 'JOGADOR'}: ${m.content}`;
}

function historyText(memory, names, limit = MAX_RECENT_MESSAGES) {
  const recent = Array.isArray(memory?.recentMessages) ? memory.recentMessages.slice(-limit) : [];
  const lines = recent
    .filter(m => m && typeof m.content === 'string')
    .map(m => historyLine(m, names));
  return lines.length ? lines.join('\n') : '(nenhuma ainda)';
}

function factsText(memory) {
  const facts = Array.isArray(memory?.facts) ? memory.facts.filter(f => typeof f === 'string').slice(-MAX_FACTS_IN_PROMPT) : [];
  return facts.length ? facts.map(f => `- ${f}`).join('\n') : '(nenhuma ainda)';
}

/** Bloco de memória de um personagem para os prompts (conversa e ação livre). */
function memoryText(memory, name, names, recentLimit = MAX_RECENT_MESSAGES) {
  return `O que ${name} lembra para sempre:
${factsText(memory)}

Resumo de tudo o que ${name} já viveu com o jogador:
${memory?.summarizedContext || '(nenhum)'}

Últimas falas e acontecimentos que ${name} presenciou:
${historyText(memory, names, recentLimit)}`;
}

module.exports = { memoryText, historyText, MAX_RECENT_MESSAGES };

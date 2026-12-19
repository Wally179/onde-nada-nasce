import { DialogueMessage, NpcMemory } from '../types/game';

/** Quantas falas/acontecimentos cada personagem guarda ao pé da letra (o resto vira resumo e lembranças). */
export const MAX_RECENT_MESSAGES = 40;
/** Quantas lembranças permanentes cada personagem guarda. */
export const MAX_FACTS = 60;
export const MAX_FACT_CHARS = 200;
export const MAX_EVENT_CHARS = 400;
export const MAX_SUMMARY_CHARS = 1500;

export type NpcMemories = Record<string, NpcMemory>;

export function emptyMemory(npcId: string): NpcMemory {
  return { npcId, summarizedContext: '', recentMessages: [], facts: [] };
}

function isMessage(m: unknown): m is DialogueMessage {
  const msg = m as DialogueMessage;
  return !!msg && typeof msg.content === 'string' && ['user', 'npc', 'event'].includes(msg.role);
}

/** Aceita memórias de saves antigos ou vindas do servidor e devolve sempre o formato completo. */
export function normalizeMemory(raw: unknown, npcId: string): NpcMemory {
  const m = (raw && typeof raw === 'object' ? raw : {}) as Partial<NpcMemory>;
  return {
    npcId,
    summarizedContext: typeof m.summarizedContext === 'string' ? m.summarizedContext.slice(0, MAX_SUMMARY_CHARS) : '',
    recentMessages: (Array.isArray(m.recentMessages) ? m.recentMessages : []).filter(isMessage).slice(-MAX_RECENT_MESSAGES),
    facts: cleanFacts(Array.isArray(m.facts) ? m.facts : []),
  };
}

export function normalizeMemories(raw: unknown): NpcMemories {
  if (!raw || typeof raw !== 'object') return {};
  return Object.fromEntries(Object.entries(raw as Record<string, unknown>).map(([id, m]) => [id, normalizeMemory(m, id)]));
}

function cleanFacts(facts: unknown[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const f of facts) {
    if (typeof f !== 'string') continue;
    const text = f.trim().slice(0, MAX_FACT_CHARS);
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
  }
  return out.slice(-MAX_FACTS);
}

function withMemory(memories: NpcMemories, id: string, change: (m: NpcMemory) => NpcMemory): NpcMemories {
  return { ...memories, [id]: change(memories[id] ?? emptyMemory(id)) };
}

/** Cada personagem da lista passa a lembrar destas falas/acontecimentos. */
export function appendMessages(memories: NpcMemories, npcIds: string[], messages: DialogueMessage[]): NpcMemories {
  if (!messages.length) return memories;
  return npcIds.reduce((acc, id) => withMemory(acc, id, m => ({
    ...m,
    recentMessages: [...m.recentMessages, ...messages].slice(-MAX_RECENT_MESSAGES),
  })), memories);
}

export function setSummaries(memories: NpcMemories, summaries: Record<string, string>): NpcMemories {
  return Object.entries(summaries)
    .filter(([, s]) => typeof s === 'string' && s.trim())
    .reduce((acc, [id, s]) => withMemory(acc, id, m => ({ ...m, summarizedContext: s.trim().slice(0, MAX_SUMMARY_CHARS) })), memories);
}

/** Soma lembranças novas às antigas, sem repetir. As mais antigas saem só quando passa do limite. */
export function addFacts(memories: NpcMemories, facts: Record<string, string[]>): NpcMemories {
  return Object.entries(facts)
    .filter(([, list]) => Array.isArray(list) && list.length)
    .reduce((acc, [id, list]) => withMemory(acc, id, m => ({ ...m, facts: cleanFacts([...m.facts, ...list]) })), memories);
}

/** O que o servidor guardou é sempre o mais novo: vence a cópia do save para o mesmo personagem. */
export function mergeMemories(local: NpcMemories, remote: NpcMemories): NpcMemories {
  return { ...local, ...remote };
}

/** Texto curto de um acontecimento (ação livre) para a memória de quem viu. */
export function describeEvent(action: string, narrative: string): string {
  const text = `O jogador fez: "${action.trim()}". Resultado: ${narrative.trim()}`;
  return text.length > MAX_EVENT_CHARS ? text.slice(0, MAX_EVENT_CHARS - 1) + '…' : text;
}

/** Quais personagens mudaram desde a última vez que foram guardados (comparando o conteúdo). */
export function changedMemoryIds(current: NpcMemories, saved: Record<string, string>): string[] {
  return Object.keys(current).filter(id => JSON.stringify(current[id]) !== saved[id]);
}

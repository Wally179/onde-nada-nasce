import { DialogueMessage } from '../types/game';
import { npcProfiles } from '../data/npcProfiles';
import { NpcMemories, appendMessages } from './npc-memory';

// Falas que aparecem na narração ("MECÂNICA: 'Três livros? Sério?'") e viram memória de quem falou e de quem ouviu.

/** Uma fala da narração: `speaker` ausente quer dizer que foi o jogador (VOCÊ). */
export type NarratedLine = { speaker?: string; text: string };

const PLAYER_LABEL = 'VOCE';
/** Outros nomes que a narração usa para a mesma pessoa. */
const EXTRA_LABELS: Record<string, string> = { DEBORA: 'mecanica', RENAN: 'muro', VENDEDOR: 'vendedor_posto', MOTORISTA: 'motorista' };

const plainLabel = (label: string) => label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();

const SPEAKER_BY_LABEL: Record<string, string> = {
  ...Object.fromEntries(Object.entries(npcProfiles).map(([id, p]) => [plainLabel(p.codinome), id])),
  ...EXTRA_LABELS,
};

/** NOME: 'fala' ou NOME (baixinho): 'fala'; em minúsculas (jeito da IA) só no começo da linha. A aspa só fecha antes de algo que não seja letra (d'água não fecha). */
const SPEECH = /(?:(?<![\p{L}])(\p{Lu}{3,}(?: \p{Lu}{3,})*)|(?<=^|\n)(?:[OA] )?(\p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+)?))(?: \([^)\n]*\))?: ?(?:'([^\n]+?)'|"([^\n]+?)"|“([^\n]+?)”)(?![\p{L}\d])/gu;

/** Tudo o que alguém disse num trecho da narração, na ordem. */
export function narratedLines(narration: string): NarratedLine[] {
  return [...narration.matchAll(SPEECH)].flatMap(([, caps, titled, single, double, curly]) => {
    const name = plainLabel(caps ?? titled);
    const text = (single ?? double ?? curly).trim();
    if (name === PLAYER_LABEL) return [{ text }];
    const speaker = SPEAKER_BY_LABEL[name];
    return speaker ? [{ speaker, text }] : [];
  });
}

function toMessage({ speaker, text }: NarratedLine): DialogueMessage {
  return speaker
    ? { role: 'npc', content: text, speaker, narrated: true }
    : { role: 'user', content: text, narrated: true };
}

const sameLine = (a: DialogueMessage, b: DialogueMessage) => a.role === b.role && a.speaker === b.speaker && a.content === b.content;

/**
 * Quem falou na narração e quem estava junto passa a lembrar das falas. Uma cena narrada de novo
 * não repete a fala: ela volta para o fim. Com `onlyMissing`, só entra o que ninguém guardou ainda.
 */
export function rememberNarration(memories: NpcMemories, narration: string[], party: string[], onlyMissing = false): NpcMemories {
  return narration.reduce((acc, text) => {
    const lines = narratedLines(text);
    const speakers = lines.flatMap(l => l.speaker ?? []);
    if (!speakers.length) return acc;
    const messages = lines.map(toMessage);
    return [...new Set([...speakers, ...party])].reduce((all, id) => {
      const known = all[id]?.recentMessages ?? [];
      if (onlyMissing) return appendMessages(all, [id], messages.filter(m => !known.some(k => sameLine(k, m))));
      const kept = known.filter(k => !(k.narrated && messages.some(m => sameLine(k, m))));
      const cleaned = all[id] ? { ...all, [id]: { ...all[id], recentMessages: kept } } : all;
      return appendMessages(cleaned, [id], messages);
    }, acc);
  }, memories);
}

/** Separa o que já era passado do que acabou de ser dito na narração (as últimas falas, sem conversa depois). */
export function splitJustSaid(messages: DialogueMessage[]): { before: DialogueMessage[]; justSaid: DialogueMessage[] } {
  const lastChat = messages.map(m => !m.narrated).lastIndexOf(true);
  return { before: messages.slice(0, lastChat + 1), justSaid: messages.slice(lastChat + 1) };
}

import { npcProfiles } from './npcProfiles';

/** NPCs de cena sem ficha completa: só o nome que aparece na tela. */
const MINOR_NPC_NAMES: Record<string, string> = {
  cambistas: 'Cambistas',
  passageiros: 'Passageiros',
  vendedor_posto: 'Vendedor do posto',
  carroceiro: 'Carroceiro',
};

/** Ids antigos que apontam para o mesmo personagem. */
const NPC_ALIASES: Record<string, string> = { ed_fisica: 'muro' };

export function canonicalNpcId(id: string): string {
  return NPC_ALIASES[id] ?? id;
}

export function npcName(id: string): string {
  const canonical = canonicalNpcId(id);
  return npcProfiles[canonical]?.codinome ?? MINOR_NPC_NAMES[canonical] ?? canonical.replace(/_/g, ' ');
}

/** Nomes de todos os NPCs conhecidos, para o Mestre (IA). */
export const NPC_NAMES: Record<string, string> = {
  ...Object.fromEntries(Object.entries(npcProfiles).map(([id, p]) => [id, p.codinome])),
  ...MINOR_NPC_NAMES,
};

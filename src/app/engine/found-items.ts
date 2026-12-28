/**
 * Itens que a IA pôs na história (o pão da dispensa, a chave que abre a dispensa). A IA escolhe o que é e o tipo
 * de efeito; quanto ele vale, quantos cabem e até quando uma chave dura é decidido aqui. Funções puras.
 */
import type { ItemDef } from '../data/items';
import type { Effects, FoundEffect, FoundItem } from '../types/world';
import type { StoryNode } from '../types/game';
import type { EngineState } from './story-engine';

/** Menos que os itens escritos à mão (25 de fôlego, 8 de vida, 10 de sanidade), que custam espaço na mochila. */
const EFFECTS: Record<FoundEffect, Effects> = {
  folego: { stamina: 15 },
  vida: { hp: 4 },
  sanidade: { sanity: 6 },
};
const MAX_FOUND_PER_SCENE = 2;
const MAX_CONSUMABLES_CARRIED = 3;

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const MONEY = /\b(dinheiro|trocados?|moedas?|cruzeiros?|cedulas?|notas? de)\b/;
const MEDICINE = /\b(aspirinas?|comprimidos?|analgesicos?|remedios?|curativos?|esparadrapo|gazes?|algodao|pomada|band-?aid|merthiolate)\b/;
const COMFORT = /\b(cigarros?|cha|velas?|chocolates?|bombo(?:m|ns)|cervejas?|pinga|cachaca)\b/;
const FOOD = /\b(pao|paes|comida|lanches?|bolachas?|biscoitos?|salgad\w+|coxinhas?|pastel|pasteis|pacocas?|chicletes?|pirulitos?|amendoi(?:m|ns)|frutas?|bananas?|macas?|laranjas?|sanduiches?|misto quente|miojos?|marmitas?|pizza|bolos?|goiabada|rapadura|cafe|cafezinho|agua|refrigerantes?|guarana|sucos?|leite|balas? de (?:hortela|menta|goma|leite|mel|coco))\b/;
/** "Chaves da dispensa" diz o que abre; "Chave de latão", não. */
const NAMED_KEY = /^chaves? d[ao]s? (.+)$/;

function guessEffect(name: string): FoundEffect | null {
  const text = plain(name);
  if (MEDICINE.test(text)) return 'vida';
  if (COMFORT.test(text)) return 'sanidade';
  return FOOD.test(text) ? 'folego' : null;
}

/** Item de um save de antes desta regra: o nome diz o que ele é, ou null se não disser. */
function guessFound(name: string): FoundItem | null {
  const text = plain(name);
  const opens = NAMED_KEY.exec(text)?.[1];
  if (opens) return { kind: 'chave', opens };
  if (/\bchaves?\b/.test(text)) return null;
  const effect = guessEffect(name);
  if (effect) return { kind: 'consumivel', effect };
  return MONEY.test(text) ? { kind: 'dinheiro' } : null;
}

const infoOf = (state: EngineState, name: string): FoundItem | null => state.world.foundItems[name] ?? guessFound(name);

const USE_TEXT: Record<FoundEffect, { label: string; result: string; notNeeded: string; examine: string }> = {
  folego: {
    label: 'Consumir', result: 'Você não deixa sobrar nada. O corpo agradece antes da cabeça.',
    notNeeded: 'Suas pernas ainda aguentam. Melhor guardar.', examine: 'Dá para recuperar um pouco de fôlego.',
  },
  vida: {
    label: 'Usar no machucado', result: 'Você cuida do machucado como dá. Ajuda mais do que parecia.',
    notNeeded: 'Não há machucado para cuidar. Melhor guardar.', examine: 'Dá para cuidar de um machucado pequeno.',
  },
  sanidade: {
    label: 'Parar um minuto', result: 'Você para um minuto só para isso. A cabeça volta para o lugar.',
    notNeeded: 'Sua cabeça está no lugar. Melhor guardar para quando não estiver.', examine: 'Coisa pequena, mas acalma.',
  },
};

/** Como o item aparece na mochila. Sem informação e com um nome que não diz nada, é só um objeto guardado. */
export function foundItemDef(name: string, info: FoundItem | null = guessFound(name)): ItemDef {
  const base = { name, aliases: [] };
  if (info?.kind === 'chave') {
    return { ...base, icon: '⚷', category: 'ferramenta', description: info.description ?? 'Abre alguma coisa aqui perto.', examine: `Serve em: ${info.opens ?? 'algo deste lugar'}. Fora daqui, não abre nada.` };
  }
  if (info?.kind === 'dinheiro') {
    return { ...base, icon: '$', category: 'dinheiro', description: info.description ?? 'Dinheiro trocado.', examine: 'Paga alguma coisa pequena, enquanto o preço não muda.' };
  }
  if (info?.kind === 'consumivel') {
    const effect = info.effect ?? guessEffect(name) ?? 'folego';
    const { examine, ...use } = USE_TEXT[effect];
    return {
      ...base, icon: '●', category: 'consumivel', description: info.description ?? 'Algo simples, para a hora certa.', examine,
      use: { ...use, result: info.useText ?? use.result, effects: EFFECTS[effect] },
    };
  }
  return { ...base, icon: '◆', category: 'pessoal', description: 'Algo que você pegou pelo caminho.', examine: 'Você revira o objeto nas mãos. Ainda não sabe para que serve.' };
}

/** Guarda o que a IA deu, com o que se sabe do item. */
export function addFound(state: EngineState, name: string, info: FoundItem | null, nodeId: string): EngineState {
  return {
    ...state,
    inventory: state.inventory.includes(name) ? state.inventory : [...state.inventory, name],
    world: info ? { ...state.world, foundItems: { ...state.world.foundItems, [name]: { ...info, at: nodeId } } } : state.world,
  };
}

/** O que a IA já improvisou nesta cena, mesmo que já tenha sido usado. */
export const foundHere = (state: EngineState, nodeId: string): string[] =>
  Object.keys(state.world.foundItems).filter(n => state.world.foundItems[n].at === nodeId);

/** Dá para achar mais dinheiro ou consumível fora da lista da cena? */
export function canImprovise(state: EngineState, nodeId: string): boolean {
  const extras = foundHere(state, nodeId).filter(n => state.world.foundItems[n].kind !== 'chave');
  const carried = state.inventory.filter(n => infoOf(state, n)?.kind === 'consumivel');
  return extras.length < MAX_FOUND_PER_SCENE && carried.length < MAX_CONSUMABLES_CARRIED;
}

const flagName = (text: string) => plain(text).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');

/** Uma chave que abriu o que tinha para abrir sai da mochila, e o mundo lembra do que está aberto. */
export function spendKey(state: EngineState, name: string): EngineState | null {
  const info = infoOf(state, name);
  if (info?.kind !== 'chave' || !state.inventory.includes(name)) return null;
  return {
    ...state,
    inventory: state.inventory.filter(i => i !== name),
    world: { ...state.world, flags: { ...state.world.flags, ['abriu_' + flagName(info.opens ?? name)]: true } },
  };
}

/** Os cômodos da república são um lugar só; fora dela, vale o nome antes do traço. */
const placeOf = (node: StoryNode | undefined): string =>
  !node || /rep[úu]blica|quarto da mec[âa]nica/i.test(node.location) ? 'república' : node.location.split(' - ')[0];

/** Chaves só servem onde foram achadas: ao sair dali, ficam. */
export function leaveKeysBehind(state: EngineState, next: StoryNode, nodes: Record<string, StoryNode>): { state: EngineState; left: string[] } {
  const left = state.inventory.filter(name => {
    const info = infoOf(state, name);
    return info?.kind === 'chave' && placeOf(nodes[info.at ?? '']) !== placeOf(next);
  });
  return { state: left.length ? { ...state, inventory: state.inventory.filter(i => !left.includes(i)) } : state, left };
}

import type { Effects, FoundItem } from '../types/world';
import { foundItemDef } from '../engine/found-items';

/**
 * Catálogo de itens. O inventário guarda o `name` de cada item; a IA e as cenas usam o mesmo nome.
 * `aliases` ajuda a reconhecer o item quando a IA o descreve com outras palavras.
 */
export type ItemCategory = 'pista' | 'ferramenta' | 'dinheiro' | 'arma' | 'pessoal' | 'consumivel';

export type ItemDef = {
  name: string;
  icon: string;
  category: ItemCategory;
  description: string;
  /** Texto mais longo mostrado ao examinar o item. */
  examine: string;
  aliases: string[];
  /** Espaço que ocupa na mochila (sem isto, vai no bolso). */
  size?: number;
  /** Dá para usar pela mochila; o item se gasta. */
  use?: ItemUse;
};

export type ItemUse = {
  label: string;
  effects: Effects;
  result: string;
  /** Resposta quando usar agora não mudaria nada. */
  notNeeded: string;
};

export const ITEMS: ItemDef[] = [
  {
    name: 'Carta da Tia Maria',
    icon: '✉',
    category: 'pista',
    description: 'Papel antigo com cheiro de rio e ferrugem.',
    examine: 'A letra trêmula da tia-avó pede que você vá a Botucatu. As últimas palavras, "terá que temer nada", parecem escritas com mais força que o resto, quase rasgando o papel.',
    aliases: ['carta'],
  },
  {
    name: '300 Cruzeiros Reais',
    icon: '$',
    category: 'dinheiro',
    description: 'Notas amassadas. Com o Plano Real chegando, ninguém sabe quanto vão valer amanhã.',
    examine: 'Dá para a passagem de ônibus e um café na rodoviária. Talvez um pouco mais, se ninguém reajustar o preço até lá.',
    aliases: ['cruzeiro', 'dinheiro', 'notas'],
  },
  {
    name: 'Canivete suíço',
    icon: '⚒',
    category: 'ferramenta',
    size: 1,
    description: 'Vermelho, com a lâmina meio cega. Estava no fundo da gaveta.',
    examine: 'Lâmina, chave de fenda, saca-rolhas e uma tesourinha que ainda corta. Serve para forçar uma fechadura simples ou cortar uma corda.',
    aliases: ['canivete'],
  },
  {
    name: 'Moeda de 1 Real',
    icon: '◉',
    category: 'dinheiro',
    description: 'Uma moeda nova, brilhante demais para 1994.',
    examine: 'O Real ainda nem entrou em circulação. Você não lembra de onde ela veio. A data cunhada está ilegível, como se tivesse sido apagada por dentro.',
    aliases: ['moeda'],
  },
  {
    name: 'Jornal dobrado',
    icon: '▤',
    category: 'pista',
    description: 'Folha de jornal esquecida num banco da rodoviária.',
    examine: 'Uma nota pequena no canto da página fala de moradores sumidos numa vila perto de Botucatu. A polícia diz que "foram embora por vontade própria".',
    aliases: ['jornal', 'manchete'],
  },
  {
    name: 'Revólver .38 raspado (6 balas)',
    icon: '⌐',
    category: 'arma',
    description: 'Numeração raspada. Pesado e frio.',
    examine: 'Seis balas no tambor. Contra gente, resolve. Contra o que está em Botucatu, você não tem tanta certeza.',
    aliases: ['revólver', 'revolver', '.38', 'arma'],
  },
  {
    name: 'Anotações do Orelhão',
    icon: '✎',
    category: 'pista',
    description: 'O que o seu irmão contou na ligação, escrito às pressas.',
    examine: 'Botucatu. A vila da Tia Maria. O posto de gasolina no fim da linha do ônibus. Uma frase sublinhada duas vezes: "se eu não ligar de volta, vem atrás".',
    aliases: ['anotações', 'anotacoes'],
  },
  {
    name: 'Foto dos três',
    icon: '▣',
    category: 'pessoal',
    size: 1,
    description: 'Vocês três na laje, espremidos no quadro. Ninguém lembra quem tirou.',
    examine: 'O Muro saiu de olho fechado. A Mecânica está rindo de alguma coisa fora da foto. Você está no meio. Atrás, na letra dela: "churrasco, 93. o carvão era do vizinho."',
    aliases: ['foto'],
  },
  {
    name: 'Gravador com a fita dos três',
    icon: '◫',
    category: 'pessoal',
    size: 2,
    description: 'Um gravador de mão, pesado, com uma fita K7 dentro. Sem pilhas.',
    examine: 'Na etiqueta, "NÃO APAGAR". É uma madrugada inteira de vocês três falando bobagem. Dá para ouvir o Renan cantando, a Débora mandando ele parar, e os dois chamando você pelo nome.',
    aliases: ['gravador', 'fita k7'],
  },
  {
    name: 'Pilhas do controle',
    icon: '▮',
    category: 'ferramenta',
    size: 1,
    description: 'Duas pilhas pequenas, tiradas do controle da TV.',
    examine: 'Meio gastas. Dão conta de alguma coisa pequena, por pouco tempo.',
    aliases: ['pilha'],
  },
  {
    name: 'Balas de café',
    icon: '●',
    category: 'pessoal',
    size: 1,
    description: 'Um punhado, de quem vira noite estudando.',
    examine: 'Duras como pedra e doces demais. Seguram o corpo quando ele quer parar.',
    aliases: ['balas de café', 'bala de café'],
    use: {
      label: 'Mastigar',
      effects: { stamina: 25 },
      result: 'Você mastiga três de uma vez. O açúcar chega antes do café, e as pernas lembram para que servem.',
      notNeeded: 'Você não está cansado. Melhor guardar.',
    },
  },
  {
    name: 'Mertiolate',
    icon: '✚',
    category: 'ferramenta',
    size: 1,
    description: 'Do que arde. Vem com um rolo de gaze.',
    examine: 'A Mecânica jura que o que não arde não funciona.',
    aliases: ['mertiolate', 'gaze'],
    use: {
      label: 'Passar no machucado',
      effects: { hp: 8 },
      result: 'Arde como se fosse pessoal. Você enrola a gaze por cima e o sangue para.',
      notNeeded: 'Você não está machucado. E isso arde.',
    },
  },
  {
    name: 'Moletom do Muro',
    icon: '◓',
    category: 'pessoal',
    size: 2,
    description: 'Cabem dois de você dentro. Ocupa meia mochila.',
    examine: 'Tem cheiro de sabão em pó e de casa. A manga está puída no lugar em que você sempre segura.',
    aliases: ['moletom'],
    use: {
      label: 'Vestir',
      effects: { sanity: 10 },
      result: 'Você veste e puxa as mangas por cima das mãos. O cheiro de casa dura só um pouco, mas dura.',
      notNeeded: 'Sua cabeça está no lugar. Melhor guardar para quando não estiver.',
    },
  },
  {
    name: 'Baseado',
    icon: '∿',
    category: 'consumivel',
    description: 'Torto, amassado, escondido na almofada para uma emergência.',
    examine: 'Acalma a cabeça e deixa as pernas de gelatina. Na sala, com companhia, rende mais.',
    aliases: ['baseado', 'baseadinho'],
    use: {
      label: 'Acender',
      effects: { sanity: 12, stamina: -15 },
      result: 'Você fuma devagar, olhando para nada em especial. Os ombros descem primeiro. As pernas, logo depois.',
      notNeeded: 'Agora não é hora.',
    },
  },
];

const normalize = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Encontra o item do catálogo pelo nome exato ou por um apelido contido no texto. */
export function findItem(text: string): ItemDef | undefined {
  const t = normalize(text);
  return ITEMS.find(i => normalize(i.name) === t)
    ?? ITEMS.find(i => i.aliases.some(a => t.includes(normalize(a))));
}

/** Nome canônico para guardar no inventário (o texto original se não estiver no catálogo). */
export function canonicalItemName(text: string): string {
  return findItem(text)?.name ?? text.trim();
}

/** Definição de um item guardado. Fora do catálogo, vale o que se sabe dele (`info`) ou o que o nome diz. */
export function itemDefFor(name: string, info?: FoundItem): ItemDef {
  return ITEMS.find(i => i.name === name) ?? foundItemDef(name, info);
}

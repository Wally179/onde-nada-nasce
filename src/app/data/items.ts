/**
 * Catálogo de itens. O inventário guarda o `name` de cada item; a IA e as cenas usam o mesmo nome.
 * `aliases` ajuda a reconhecer o item quando a IA o descreve com outras palavras.
 */
export type ItemCategory = 'pista' | 'ferramenta' | 'dinheiro' | 'arma' | 'pessoal';

export type ItemDef = {
  name: string;
  icon: string;
  category: ItemCategory;
  description: string;
  /** Texto mais longo mostrado ao examinar o item. */
  examine: string;
  aliases: string[];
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

/** Definição para mostrar na tela de inventário, mesmo de itens fora do catálogo. */
export function itemDefFor(name: string): ItemDef {
  return findItem(name) ?? {
    name,
    icon: '◆',
    category: 'pessoal',
    description: 'Algo que você pegou pelo caminho.',
    examine: 'Você revira o objeto nas mãos. Ainda não sabe para que serve.',
    aliases: [],
  };
}

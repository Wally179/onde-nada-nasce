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
  /** Como fica quando o jogador dá o item a um companheiro, por id (sem isto, um texto geral). */
  given?: Record<string, string>;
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
    examine: 'O da passagem está separado no outro bolso. Este é para o caminho: um almoço, um azar. Se ninguém reajustar o preço até lá.',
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
    name: 'Recado do Rio',
    icon: '✎',
    category: 'pista',
    description: 'Letra corrida, a caneta falhando no fim: três nomes de São Paulo, o endereço de um sobrado no Rio e o lugar da caixa.',
    examine: 'Letra corrida, a caneta falhando no fim: três nomes de São Paulo, o endereço de um sobrado no Rio e o lugar da caixa.',
    aliases: ['recado'],
  },
  {
    name: 'Cadernos da Tia Maria',
    icon: '▤',
    category: 'pista',
    description: 'Três cadernos de capa dura, um deles queimado na ponta.',
    examine: 'Receita, conta de luz e investigação, tudo na mesma página. Ela não separava as coisas.',
    aliases: ['cadernos da tia', 'cadernos dela'],
  },
  {
    name: 'Bilhete dos dois dias',
    icon: '✎',
    category: 'pista',
    description: 'Um bilhete da Maria para ela mesma.',
    examine: '"Aguentei dois dias longe dela. No terceiro eu já pensava: e se acharem? Já estão com ela. Voltei para conferir. Longe não resolve."',
    aliases: ['bilhete da maria', 'bilhete da tia', 'bilhete dela'],
  },
  {
    name: 'Maços da Tia Maria',
    icon: '$',
    category: 'dinheiro',
    description: 'Cruzeiros reais amarrados com barbante. Muitos, e valendo menos a cada dia.',
    examine: 'Dinheiro de uma vida, contado muitas vezes. Paga um lanche, umas fichas, uma pensão.',
    aliases: ['maços da maria', 'maços de cruzeiro', 'dinheiro da tia'],
  },
  {
    name: 'Figurinha do Romário',
    icon: '▣',
    category: 'pessoal',
    description: 'Do álbum de 94. Uma ponta amassada de tanto bater.',
    examine: 'O menino deu para dar sorte. No verso, a letra dele: "repetida não".',
    aliases: ['figurinha do rom'],
  },
  {
    name: 'Envelope da Aparecida',
    icon: '✉',
    category: 'pista',
    description: 'Três nomes de São Paulo e a foto de um sobrado no Rio, sem a rua.',
    examine: 'Um treinador, uma técnica de rádio, um aluno de História. No verso, três linhas a lápis, uma para cada um.',
    aliases: ['envelope da maria', 'envelope do arquivo'],
  },
  {
    name: 'Guardanapo com o endereço',
    icon: '▭',
    category: 'pista',
    description: 'Um endereço no Rio, em letra caprichada. Segunda, às oito.',
    examine: 'Parece convite de aniversário. Embaixo do endereço, um sorriso desenhado.',
    aliases: ['guardanapo do endereço', 'endereço da sede'],
  },
  {
    name: 'Fita da pensão',
    icon: '◫',
    category: 'pessoal',
    description: 'Três músicas e muito chiado.',
    examine: 'Dá para ouvir o ventilador no fundo. Na etiqueta, só a data.',
    aliases: ['fita da pensão'],
  },
  {
    name: 'Páginas arrancadas',
    icon: '▤',
    category: 'pista',
    description: 'Quatro folhas dobradas, a letra da Maria correndo.',
    examine: '"Não foi feita para guardar. Foi feita para dormir. Alguém já a fez dormir uma vez, e não foi com força."',
    aliases: ['páginas da maria', 'páginas da tia'],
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
      notNeeded: 'Suas pernas ainda aguentam. Melhor guardar.',
      given: {
        muro: 'O Muro abre a mão e você despeja o punhado inteiro. Ele mastiga tudo de uma vez, com um barulho de brita, e endireita as costas.',
        mecanica: 'A Mecânica conta as balas, devolve uma para você e come o resto. É assim que ela diz obrigada.',
      },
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
      notNeeded: 'Não há machucado para cuidar. E isso arde.',
      given: {
        muro: 'O Muro olha para o outro lado e aperta o seu ombro com cuidado demais. Você enrola a gaze. Ele só respira de novo no último nó.',
        mecanica: 'A Mecânica xinga você, o frasco e a farmácia, nessa ordem. Depois confere o curativo e não acha defeito.',
      },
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
      given: {
        muro: 'O Muro veste o próprio moletom e cheira a manga. Tem o seu cheiro agora. Ele não fala nada, mas os ombros descem.',
        mecanica: 'O moletom vai até o joelho da Mecânica. Ela some dentro do capuz por um minuto e volta melhor.',
      },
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
  {
    name: 'Passagem para Botucatu',
    icon: '▭',
    category: 'pista',
    description: 'Papel fino, carimbado às pressas.',
    examine: 'Você pediu ida e volta. No bilhete só está impressa a ida. No lugar da volta, o moço do guichê carimbou o espaço em branco.',
    aliases: ['passagem'],
  },
  {
    name: 'Bolinhos de chuva',
    icon: '●',
    category: 'consumivel',
    description: 'Embrulhados num guardanapo de pano, com dois nós.',
    examine: 'Canela, açúcar e trinta anos de prática. O guardanapo tem um nome bordado, mas a linha desbotou.',
    aliases: ['bolinho'],
    use: {
      label: 'Comer',
      effects: { stamina: 15, sanity: 4 },
      result: 'Ainda estão macios. Por três mordidas você está na cozinha de alguém, e é de manhã.',
      notNeeded: 'Agora não. Bolinho bom merece fome.',
      given: {
        muro: 'O Muro come o primeiro inteiro e o segundo em pedacinhos, para durar.',
        mecanica: "MECÂNICA: 'Tá, isso aqui é bom.' Vindo dela, é uma medalha.",
      },
    },
  },
  {
    name: 'Caixa de fósforos',
    icon: '♨',
    category: 'ferramenta',
    description: 'Brinde da lanchonete. Restam uns poucos.',
    examine: 'Na tampa, um farol. Embaixo dele, "luz nunca é demais".',
    aliases: ['fósforo'],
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

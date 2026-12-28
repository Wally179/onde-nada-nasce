import type { Condition } from '../types/world';
import type { ItemDef } from './items';

/** Algo que o companheiro leva; `when` diz em que situação está com ele. É dele: não vai para a mochila do jogador. */
export type CompanionItem = Pick<ItemDef, 'name' | 'icon' | 'description' | 'examine'> & { when?: Condition };

/** O que a tela do companheiro mostra ao jogador (o resto da ficha, em npcProfiles.ts, é só para o Mestre). */
export type CompanionSheet = {
  course: string;
  /** Como a pessoa é, para quem convive com ela. */
  manner: string;
  fear: string;
  /** A vida antes do jogo, um parágrafo por item. Vale também para o Caçula: nunca fala com "você". */
  before: string[];
  items: CompanionItem[];
};

/** Quem saiu de casa às pressas (veio pelo telefone ou foi com o Caçula) não trouxe mala. */
const MURO_PACKED: Condition = { notFlag: ['muro_veio_atras', 'cacula_foi_a_republica'] };

/** Um para cada personagem que pode entrar no grupo. */
export const COMPANIONS: Record<string, CompanionSheet> = {
  mecanica: {
    course: 'Engenharia Mecânica, 4º ano, USP',
    manner: 'Não acredita em nada que não dê para desmontar. Reclama de quem ama e conserta as coisas da pessoa enquanto reclama.',
    fear: 'Voltar para Osasco sem o diploma.',
    before: [
      'A Débora aprendeu a ler em manual de carburador. Cresceu na oficina do pai, em Osasco, sentada num pneu, entregando a chave certa antes de ele pedir. Aos doze já sabia pelo barulho o que o carro tinha. Os fregueses achavam uma graça e pediam para falar com o pai dela.',
      'Foi no balcão da oficina que ela conheceu o Renan, em 89. Ele apareceu com uma moto emprestada que não pegava. Ela fez pegar. Na semana seguinte a moto quebrou de novo, e na outra também, até ela descobrir que era ele quem soltava o fio.',
      'Em 90, o Plano Collor prendeu o dinheiro de todo mundo, e quem está sem dinheiro não conserta carro. A oficina fechou antes do fim do ano. Ela ajudou o pai a carregar as máquinas para o caminhão do comprador, sem dizer nada. Na mesma semana, fez a inscrição para Engenharia Mecânica.',
      'No primeiro dia de aula, um professor perguntou se ela tinha errado de sala. Ela tirou a maior nota da turma dele e nunca mais tocou no assunto, a não ser toda vez que bebe.',
      'O pai liga aos domingos e pergunta da faculdade. Ela diz que está tudo ótimo, inclusive nos meses em que o aluguel sai em moeda. Faz três anos que o copo do banheiro da república tem três escovas de dente. Ela reclama das três, e é ela quem compra as novas.',
    ],
    items: [
      {
        name: 'Caderno de listas', icon: '▤',
        description: 'Capa dura, canto queimado de solda.',
        examine: 'Tem lista de peça, lista de mercado e lista de quem deve o quê na república. A última página diz só "voltar", sublinhado.',
      },
      {
        name: 'Chave da oficina', icon: '⚷',
        description: 'Uma chave de cadeado, gasta de tanto uso.',
        examine: 'O cadeado foi vendido junto com o portão, em 90. Ela diz que guarda porque é latão bom.',
      },
      {
        name: 'Isqueiro', icon: '♨',
        description: 'De plástico, transparente, quase no fim.',
        examine: 'Ela não fuma. É para esquentar parafuso que não quer sair.',
        // Sozinha com o jogador, ela joga o isqueiro fora na descida
        when: { any: [{ notVisited: 'cap1_a_descida' }, { inParty: 'muro' }] },
      },
      {
        name: 'Chicletes', icon: '●',
        description: 'Meio pacote, de hortelã.',
        examine: 'Quando ela para de mascar, é porque está prestando atenção de verdade.',
      },
      {
        name: 'Vidrinho de perfume', icon: '♦',
        description: 'Doce, daqueles de farmácia.',
        examine: 'Fica no bolso de dentro, enrolado numa flanela. Perfume com um pouco de solda por cima: é assim que se sabe que ela passou.',
      },
    ],
  },
  muro: {
    course: 'Educação Física, 3º ano, USP',
    manner: 'Fala pouco e chega antes. Se alguém está com frio, com fome ou com medo, ele já levantou.',
    fear: 'Não dar conta de proteger quem importa.',
    before: [
      'O Renan é o mais velho de quatro irmãos, de uma cidade do interior de Minas onde todo mundo sabe o nome do cachorro de todo mundo. Aos dez, carregava saco de ração com o pai e um irmão no ombro, às vezes na mesma viagem.',
      'Aos dezoito, desceu para São Paulo com uma mala e a promessa de um teste. Virou zagueiro de time pequeno, desses que pagam quando dá. O apelido nasceu ali: pelo lado dele ninguém passava. Mais tarde inventaram outra explicação para o "Muro", menos gentil. Ele conhece as duas e ficou com a primeira.',
      'Em 90, num jogo que não valia nada, o joelho direito estourou. Ele conta que ouviu antes de sentir. O clube pagou o táxi até o hospital e não ligou mais. Quem apareceu foi a Débora, com um livro de anatomia da biblioteca debaixo do braço, explicando que joelho é só uma dobradiça malfeita.',
      'Levou um ano para voltar a andar direito e mais um para passar no vestibular. Se não dava mais para jogar, dava para ficar perto do campo. Quando reprovou em cálculo, a turma riu. Uma pessoa não riu, e estudou com ele até ele passar. Ele nunca agradeceu em voz alta. Também nunca esqueceu.',
      'Para a mãe, no telefone, ele diz que o joelho está novo. Quando o tempo vira, vai mancando até a cozinha e esquenta a marmita dos três.',
    ],
    items: [
      {
        name: 'Jaqueta', icon: '◓',
        description: 'A única coisa com manga que ele admite usar.',
        examine: 'Os ombros estão esticados. Quase sempre termina a noite nas costas de outra pessoa.',
      },
      {
        name: 'Medalhinha de Nossa Senhora', icon: '✚',
        description: 'Presa numa correntinha fina demais para aquele pescoço.',
        examine: 'A mãe colocou nele na rodoviária, no dia em que ele saiu de Minas. Ele tira para tomar banho e para mais nada.',
      },
      {
        name: 'Faixa do joelho', icon: '◍',
        description: 'Elástica, bege, já sem muito elástico.',
        examine: 'Ele diz que não precisa. Está sempre no bolso.',
      },
      {
        name: 'Carteirinha do clube', icon: '▣',
        description: 'Temporada de 89. A foto é 3x4 e mesmo assim ele não coube.',
        examine: 'Renan Oliveira, zagueiro. Venceu faz cinco anos. O carimbo ainda está mais nítido que o rosto.',
      },
      {
        name: 'Quatro regatas', icon: '▥',
        description: 'Todas iguais. É a mala inteira.',
        examine: 'Estão dobradas com um capricho que ninguém esperaria. Uma tem mancha de graxa, e a graxa não é dele.',
        when: MURO_PACKED,
      },
      {
        name: 'Pão embrulhado num guardanapo', icon: '◒',
        description: 'Um pão francês, um pouco amassado.',
        examine: 'É o último pão da república. Ele ainda não contou para ninguém.',
        when: MURO_PACKED,
      },
    ],
  },
};

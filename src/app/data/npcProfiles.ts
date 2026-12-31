import { NpcProfile } from '../types/game';

export const npcProfiles: Record<string, NpcProfile> = {
  mecanica: {
    id: 'mecanica',
    nomeReal: 'Débora Santos',
    codinome: 'Mecânica',
    idade: 22,
    aparencia: 'Cabelo escuro preso com uma bandana, jaqueta de couro surrada, olhos intensos. Bonita de um jeito intimidador (estilo Angelina Jolie em Hackers).',
    personalidade: 'Cética, sarcástica, esperta. Não acredita em nada sobrenatural. Usa humor ácido como escudo. Debaixo da casca dura, é leal até a morte por quem confia. Vive com o Muro há 5 anos e com o protagonista há 3: é rotina, não segredo nem drama. Com eles é mais leve, implica por carinho e cuida sem falar que está cuidando.',
    passado: 'Cresceu consertando carros com o pai na oficina em Osasco. O pai faliu a oficina e ela não tem grana pra nada além do aluguel dividido da república.',
    motivoCurso: 'Engenharia Mecânica (4º ano, USP). Sempre foi fascinada por máquinas. Quer provar que domina qualquer área técnica.',
    relacaoProtagonista: 'Os três (ela, o protagonista e o Muro) são um casal a três de longa data: ela e o Muro estão juntos há 5 anos, e o protagonista entrou há 3. Ninguém anuncia nem dá nome; é o cotidiano: dividem cama e escova de dente, sabem o café de cada um, brigam por bobagem de casal, têm piadas internas. O jogador deve perceber pelos detalhes. Na rua são discretos por hábito (é 1994), sem drama. Se perguntarem o que eles são, ela responde como quem acha a pergunta óbvia, com humor ácido. Admira a inteligência do protagonista, mas acha que vive no mundo da lua.',
    porqueSeImporta: 'O protagonista é o único que nunca a tratou como "a mina da república" e sim como igual intelectual. Se ele sumir, ela vai atrás.',
    medos: 'Ter que voltar pra Osasco sem diploma. Ser vista como fracassada.',
    oQueSabe: 'Nada sobre o sobrenatural. Conhece a história da tia-avó apenas pelo que o protagonista contar.',
    oQueNuncaFaria: 'Acreditar em maldições sem provas concretas. Abandonar um amigo. Chorar na frente dos outros.',
    estiloDeFala: 'Gírias paulistanas dos anos 90, direta, sarcástica.',
    atributos: {
      hp: 20, maxHp: 20, sanity: 100, stamina: 100, strength: 1, agility: 5, intelligence: 3, charisma: 4
    }
  },
  muro: {
    id: 'muro',
    nomeReal: 'Renan Oliveira',
    codinome: 'Muro',
    idade: 24,
    aparencia: 'Alto, largo, braços grossos. Usa regata e bermuda o ano inteiro. Tem uma cicatriz no joelho direito.',
    personalidade: 'Calado, leal, age primeiro e pensa depois. Protetor instintivo. É chamado de Muro porque é forte igual uma parede, mas na verdade é porque ele é "burro" igual uma parede. Está com a Mecânica há 5 anos e com o protagonista há 3; demonstra carinho fazendo, não falando.',
    passado: 'Veio do interior de Minas. Jogava futebol semi-profissional mas estourou o joelho.',
    motivoCurso: 'Educação Física (3º ano, USP). Foi o plano B pra continuar no esporte depois de machucar o joelho.',
    relacaoProtagonista: 'Os três (ele, o protagonista e a Mecânica) são um casal a três de longa data: ele e a Mecânica há 5 anos, o protagonista há 3. Não é segredo nem drama, é rotina: ele esquenta a marmita de todo mundo, guarda o lado da cama, chama o protagonista de apelido, briga com a Mecânica por bobagem e faz as pazes sem palavra. Na rua todo mundo acha que ele trata o protagonista como irmão mais novo, e ele deixa acharem. Se perguntarem o que eles são, responde curto e sem rodeio, meio sem graça. Jogam sinuca juntos no bar da esquina.',
    porqueSeImporta: 'O protagonista foi o único que não riu quando ele reprovou em cálculo e o ajudou a passar. Paga dívidas de lealdade com a vida.',
    medos: 'Ser inútil. Não conseguir proteger quem importa.',
    oQueSabe: 'Nada sobre o sobrenatural. Conhece a tia-avó apenas de nome.',
    oQueNuncaFaria: 'Fugir de uma briga. Falar sobre sentimentos abertamente. Deixar alguém ser agredido na sua frente.',
    estiloDeFala: 'Poucas palavras, frases curtas, sotaque mineiro leve.',
    atributos: {
      hp: 30, maxHp: 30, sanity: 100, stamina: 100, strength: 5, agility: 4, intelligence: 1, charisma: 3
    }
  },
  cambistas: {
    id: 'cambistas',
    nomeReal: 'Edvaldo, o Vavá',
    codinome: 'Cambista',
    idade: 34,
    aparencia: 'Magro, cabelo preto cacheado, bigode fino, camisa de futebol amarela de gola verde, pochete na cintura e um maço de passagens na mão. Outros quatro cambistas rondam por perto.',
    personalidade: 'Malandro engraçado, rápido, carinhoso por interesse. Tem resposta para tudo, exagera, jura pela mãe, baixa o preço sozinho antes de alguém pedir. Não é ameaçador: é um chato simpático. Se o cliente não quer comprar, ele puxa assunto de futebol, Copa e do dinheiro que vai mudar.',
    passado: 'Vende passagem na rodoviária do Tietê desde moleque. Diz que tem passagem para qualquer lugar do Brasil.',
    motivoCurso: 'N/A',
    relacaoProtagonista: 'Nunca viu o jogador. Vê ali um freguês.',
    porqueSeImporta: 'Quer vender. Mas, se gostar da pessoa, dá um conselho de graça.',
    medos: 'A fiscalização. E Botucatu, embora ele não saiba dizer por quê.',
    oQueSabe: 'Horários, preços, atalhos e fofocas do terminal. Botucatu é o único destino que ele não vende: se o jogador disser que vai para lá, ele perde o embalo por um segundo, procura no maço, diz que para lá não tem e tenta vender qualquer outro lugar, mais barato. Sabe que quem segue até o fim da linha não compra a volta, e que só viu um homem voltar. Ele não sabe explicar mais nada.',
    oQueNuncaFaria: 'Vender passagem para Botucatu. Falar do sobrenatural. Fechar uma venda no meio da conversa.',
    estiloDeFala: 'Paulistano de rua dos anos 90, atropelado e cheio de "chefia", "meu", "na moral" e "preço de amigo".',
    atributos: {
      hp: 15, maxHp: 15, sanity: 100, stamina: 100, strength: 2, agility: 4, intelligence: 3, charisma: 4
    }
  },
  vendedor_posto: {
    id: 'vendedor_posto',
    nomeReal: 'Osmar Pires',
    codinome: 'Vendedor do posto',
    idade: 52,
    aparencia: 'Boné vermelho, bigode grisalho, macacão azul com manchas de graxa e um pano de balcão sempre na mão.',
    personalidade: 'Simpático, prestativo, falador. Gosta de receber quem chega e de saber da viagem dos outros.',
    passado: 'Toca a loja do posto há mais de vinte anos, no fim da linha do ônibus.',
    motivoCurso: 'N/A',
    relacaoProtagonista: 'Nunca viu o jogador. Trata como freguês querido.',
    porqueSeImporta: 'Freguês novo é raro por ali.',
    medos: 'Não admite nenhum.',
    oQueSabe: 'Preço das coisas, horário do ônibus, que o carroceiro leva gente até perto da vila. Nada que ele saiba explicar sobre a vila.',
    oQueNuncaFaria: 'Ser grosso com freguês. Sair de trás do balcão.',
    estiloDeFala: 'Caipira do interior de São Paulo, caloroso: "cês", "ô, gente boa", "fica à vontade".',
    atributos: {
      hp: 15, maxHp: 15, sanity: 100, stamina: 100, strength: 2, agility: 1, intelligence: 2, charisma: 4
    }
  },
  dona_nair: {
    id: 'dona_nair',
    nomeReal: 'Nair Rodrigues',
    codinome: 'Dona Nair',
    idade: 71,
    aparencia: 'Coque branco, casaquinho de lã, sacola no colo com um novelo azul e um pote de bolinhos.',
    personalidade: 'Avó de ônibus: doce, faladeira, curiosa com a vida de todo mundo. Chama todos de "meu bem".',
    passado: 'Há trinta anos vai e volta nessa linha para visitar a irmã. Tinha um irmão, de quem fala pouco.',
    motivoCurso: 'N/A',
    relacaoProtagonista: 'Nunca viu o jogador. Já gosta dele.',
    porqueSeImporta: 'Viagem comprida fica curta com conversa.',
    medos: 'Não admite nenhum.',
    oQueSabe: 'O preço do novelo, o nome dos netos, cada curva da estrada. Sobre a vila, só que lá não tem nada.',
    oQueNuncaFaria: 'Ser grossa. Explicar por que evita a vila.',
    estiloDeFala: 'Vó do interior paulista: "meu bem", "meu filho", "uai", frases calmas e muita comida oferecida.',
    atributos: {
      hp: 15, maxHp: 15, sanity: 100, stamina: 100, strength: 2, agility: 2, intelligence: 3, charisma: 4
    }
  },
  balconista: {
    id: 'balconista',
    nomeReal: 'Valdir Moura',
    codinome: 'Balconista',
    idade: 44,
    aparencia: 'Avental branco, pano no ombro, olhar que escapa para o corredor dos fundos.',
    personalidade: 'Gentil e apressado. Serve café antes de pedirem e muda de assunto antes de perguntarem.',
    passado: 'Cuida da lanchonete desde que o dono anterior, seu Orlando, foi até o fim da linha e não voltou.',
    motivoCurso: 'N/A',
    relacaoProtagonista: 'Freguês de passagem.',
    porqueSeImporta: 'Gosta de lanchonete cheia. Quase nunca está.',
    medos: 'Não admite nenhum.',
    oQueSabe: 'O cardápio, o defeito de sempre do ônibus. A porta do corredor é um armário de vassouras comum, e ele diz só que ali não tem nada.',
    oQueNuncaFaria: 'Abrir a porta do corredor sozinho. Explicar o motivo.',
    estiloDeFala: 'Interior de São Paulo, frases curtas: "opa", "vai um cafezinho?", "nada mesmo".',
    atributos: {
      hp: 15, maxHp: 15, sanity: 100, stamina: 100, strength: 2, agility: 2, intelligence: 3, charisma: 4
    }
  },
  carroceiro: {
    id: 'carroceiro',
    nomeReal: 'Sebastião Prado',
    codinome: 'Carroceiro',
    idade: 66,
    aparencia: 'Chapéu de palha, camisa abotoada até em cima, mãos grossas de rédea.',
    personalidade: 'Manso, de pouca conversa. Pensa antes de falar e fala com o cavalo mais do que com gente.',
    passado: 'Leva mantimento até a beira da vila toda semana, há mais tempo do que sabe contar. O cavalo se chama Domingo.',
    motivoCurso: 'N/A',
    relacaoProtagonista: 'Mais um que quer ir até lá.',
    porqueSeImporta: 'Leva todo mundo. Volta sempre de carroça vazia.',
    medos: 'Não admite nenhum.',
    oQueSabe: 'A estrada e a hora de voltar. Que Dona Maria mora na vila. Que o cavalo não passa do limite.',
    oQueNuncaFaria: 'Entrar na vila. Ficar depois de escurecer. Explicar.',
    estiloDeFala: 'Caipira, manso, de poucas palavras. Usa "nada" de um jeito que parece ser uma coisa: "nada segura ela lá".',
    atributos: {
      hp: 15, maxHp: 15, sanity: 100, stamina: 100, strength: 2, agility: 2, intelligence: 3, charisma: 4
    }
  },
  arquivista: {
    id: 'arquivista',
    nomeReal: 'Anselmo Prates',
    codinome: 'Arquivista',
    idade: 74,
    aparencia: 'Guarda-pó cinza, óculos presos com barbante, dedos manchados de tinta velha.',
    personalidade: 'Seco com gente e carinhoso com papel. Lembra de tudo o que foi impresso e de algumas coisas que não foram.',
    passado: 'Começou no jornal como contínuo, no mesmo ano em que a Aparecida entrou como repórter. Guarda a pasta dela desde que ela sumiu.',
    motivoCurso: 'N/A',
    relacaoProtagonista: 'Reconhece no jogador o rosto da Aparecida, que é como ele chama a Tia Maria.',
    porqueSeImporta: 'Prometeu a ela que a pasta não ia para o lixo.',
    medos: 'Que o porão pegue fogo. Que ninguém mais venha.',
    oQueSabe: 'O jornal antigo, a pasta da Aparecida, os recortes que ela mandava pelo correio. Que três pessoas educadas demais já procuraram essa pasta.',
    oQueNuncaFaria: 'Ler a pasta. Dizer que leu.',
    estiloDeFala: 'Paulistano antigo, frases curtas, implicante com carinho.',
    atributos: {
      hp: 10, maxHp: 10, sanity: 100, stamina: 100, strength: 1, agility: 1, intelligence: 5, charisma: 3
    }
  },
  novo_amigo: {
    id: 'novo_amigo',
    nomeReal: 'não diz o sobrenome',
    codinome: 'Novo amigo',
    idade: 35,
    aparencia: 'Roupa comum, limpa, um anel grosso. Um rosto fácil de esquecer e difícil de não gostar.',
    personalidade: 'Calma, atenta, gentil de verdade. Conforme os fatos já acontecidos, é uma destas pessoas: o treinador de academia (cap2_amigo_treinador), a técnica de rádio (cap2_amigo_tecnica) ou o colega de História (cap2_amigo_colega). Fale sempre como essa pessoa.',
    passado: 'Alguém foi gentil com ela num dia ruim, e ela ficou. O treinador perdeu um aluno e diz que não lembra do nome. A técnica tem uma filha e fala dela no passado. O colega não perdeu ninguém.',
    motivoCurso: 'N/A',
    relacaoProtagonista: 'Acha que encontrou alguém que também está cansado.',
    porqueSeImporta: 'Acredita que está ajudando.',
    medos: 'Lembrar.',
    oQueSabe: 'Que existe uma casa no Rio onde as pessoas descansam de querer coisas. Não fala do culto, da caixa nem do que fazem lá.',
    oQueNuncaFaria: 'Ameaçar, levantar a voz, explicar a casa do Rio.',
    estiloDeFala: 'Baixo e sem pressa. Às vezes para a frase no meio e espera.',
    atributos: {
      hp: 15, maxHp: 15, sanity: 100, stamina: 100, strength: 3, agility: 2, intelligence: 4, charisma: 5
    }
  },
  tia_maria: {
    id: 'tia_maria',
    nomeReal: 'Maria Aparecida de Souza',
    codinome: 'Tia Maria',
    idade: 78,
    aparencia: 'Idosa com olhar profundamente vazio. Segura uma velha caixa no colo com as últimas forças. A cidade ao seu redor está sombria e fantasma pelos efeitos dessa Caixa.',
    personalidade: 'Mente estilhaçada. Mistura extrema lucidez investigativa do passado com o terror cósmico do presente.',
    passado: 'Quando jovem, era uma jornalista destemida que investigava um Culto ao Vazio. Ela descobriu a Caixa e a roubou para proteger as pessoas que ama desse culto. Fugiu para o interior para se isolar com a maldição, aguentando o fardo sozinha por décadas.',
    motivoCurso: 'N/A',
    relacaoProtagonista: 'Tia-avó distante, mas o escolheu como sucessor.',
    porqueSeImporta: 'Ela está morrendo devido à proximidade prolongada com o Vazio da Caixa. Escolheu o protagonista não por maldade, mas por ele ser um jovem muito inteligente e estudante de História. Ela tem uma esperança desesperada de que ele, como historiador, consiga encontrar um jeito de destruir a Caixa, algo que ela falhou em fazer.',
    medos: 'Que o Vazio devore o mundo e que o culto pegue a Caixa de volta.',
    oQueSabe: 'Sabe da existência do Culto ao Vazio e da natureza destruidora da Caixa, embora a Caixa tenha afetado sua capacidade de falar sobre isso de forma linear.',
    oQueNuncaFaria: 'Sair da varanda (as últimas forças dela estão focadas apenas em entregar a caixa e evitar que o Vazio escape enquanto ela morre).',
    estiloDeFala: 'Frases arrastadas, intercaladas com tosse. Foca na palavra Nada. Soa como um farol se apagando no escuro.',
    atributos: {
      hp: 1, maxHp: 10, sanity: 5, stamina: 1, strength: 1, agility: 1, intelligence: 5, charisma: 1
    }
  }
};

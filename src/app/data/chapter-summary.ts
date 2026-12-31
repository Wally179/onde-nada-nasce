import type { Condition } from '../types/world';

/** Um momento do capítulo que o jogador pode ou não ter vivido. */
export type Moment = {
  when: Condition;
  lived: string;
  /** Pista para outra partida, sem contar o que acontece. */
  missed: string;
  /** Caminho escondido: só entra na conta de quem viveu, e nunca vira pista. */
  secret?: boolean;
  /** Só um dos dois passa por isto: quem saiu da república ou o Caçula, que foi atrás. Sem valor, os dois. */
  only?: 'primeiro' | 'cacula';
};

export const CHAPTER_TWO_MOMENTS: Moment[] = [
  { when: { flag: 'cap2_segurou_a_mao' }, lived: 'Segurou a mão da tia Maria.', missed: 'A tia Maria ainda tinha uma mão para segurar.' },
  { when: { flag: 'cap2_carroceiro_buscava_nada' }, lived: 'Soube quem paga o carroceiro.', missed: 'O carroceiro nunca volta sem motivo.' },
  { when: { flag: 'cap2_arquivista_contou' }, lived: 'Ouviu o arquivista até o fim.', missed: 'Alguém já tinha pedido aquela pasta.' },
  { when: { flag: 'cap2_figurinha' }, lived: 'Bateu bafo na calçada.', missed: 'Um menino fazia a chamada no degrau da padaria.' },
  { when: { flag: 'cap2_leu_as_fichas' }, lived: 'Leu quem eles eram antes.', missed: 'No verso do envelope havia três linhas a lápis.' },
  { when: { flag: 'cap2_jantou' }, lived: 'Fez um macarrão em casa.', missed: 'Havia meio pacote de espaguete na república.' },
  { when: { flag: 'cap2_confiam' }, lived: 'Deixou a frase no ar.', missed: 'Existe um jeito certo de não terminar uma frase.' },
  { when: { flag: 'cap2_sabe_a_ronda' }, lived: 'Aprendeu a rotina do sobrado.', missed: 'A luz do sobrado mudava de janela.' },
  { when: { flag: 'cap2_deu_figurinha' }, lived: 'Devolveu a figurinha a quem precisava dela.', missed: 'Uma figurinha pode valer mais para outra pessoa.' },
  { when: { flag: 'cap2_achou_as_paginas' }, lived: 'Trouxe as páginas da tia Maria.', missed: 'Na estante da sede havia um livro fora de ordem.' },
  { when: { flag: 'cap2_amigo_lembrou' }, lived: 'Fez alguém lembrar.', missed: 'Quem esquece também já foi alguém.' },
];

export const CHAPTER_ONE_MOMENTS: Moment[] = [
  { only: 'primeiro', when: { any: [{ flag: 'ganhou_no_truco' }, { flag: 'perdeu_no_truco' }] }, lived: 'Jogou truco em cima da caixa de pizza.', missed: 'Há um baralho na sala, e alguém que não sabe blefar.' },
  { only: 'primeiro', when: { any: [{ flag: 'ganhou_do_muro_na_queda_de_braco' }, { flag: 'perdeu_do_muro_na_queda_de_braco' }] }, lived: 'Mediu forças com o Muro.', missed: 'O Muro nunca recusou uma queda de braço.' },
  { secret: true, only: 'primeiro', when: { any: [{ flag: 'ganhou_no_riso' }, { flag: 'perdeu_no_riso' }] }, lived: 'Riu no sofá até a barriga doer.', missed: '' },
  { only: 'primeiro', when: { flag: 'consertou_o_radio' }, lived: 'Fez o rádio da Mecânica tocar de novo.', missed: 'O rádio da Mecânica ainda pega alguma coisa.' },
  { only: 'primeiro', when: { flag: 'mecanica_dormiu_no_ombro' }, lived: 'Emprestou o ombro para a Mecânica dormir.', missed: 'A Mecânica também passou a noite em claro. No ônibus dá para notar.' },
  { only: 'primeiro', when: { flag: 'cambista_contou_de_quem_voltou' }, lived: 'Soube do único que voltou.', missed: 'Há um destino que o cambista não vende.' },
  { only: 'primeiro', when: { flag: 'nair_contou_do_irmao' }, lived: 'Soube do irmão da Dona Nair.', missed: 'Dona Nair tinha um irmão.' },
  { only: 'primeiro', when: { flag: 'abriu_a_porta' }, lived: 'Abriu uma porta. Era só uma porta.', missed: 'No fim do corredor da lanchonete há uma porta marrom.' },
  { only: 'primeiro', when: { flag: 'motorista_confessou' }, lived: 'Descobriu por que o ônibus para sempre no mesmo lugar.', missed: 'Aquele ônibus não estava quebrado.' },
  { only: 'primeiro', when: { flag: 'muro_contou_a_gente' }, lived: 'Perguntou o que o Muro contava baixinho.', missed: 'Na carroça, o Muro contava alguma coisa.' },
  { only: 'primeiro', when: { flag: 'vendedor_avisou' }, lived: 'Ouviu o vendedor do posto até o fim.', missed: 'O vendedor do posto tinha mais a dizer.' },
  { only: 'cacula', when: { flag: 'carroceiro_trouxe_nada' }, lived: 'Soube quem levou o seu irmão.', missed: 'O carroceiro já tinha feito essa viagem.' },
  { when: { flag: 'soltou_o_cachorro' }, lived: 'Soltou um cachorro amarelo.', missed: 'Havia um cachorro naquela rua. Às vezes há.' },
];

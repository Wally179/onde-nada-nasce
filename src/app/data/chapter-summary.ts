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

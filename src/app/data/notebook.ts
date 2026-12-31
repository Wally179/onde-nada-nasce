import type { Condition } from '../types/world';

/** O que alguém disse do lugar, anotado quando o jogador ouviu. */
export type NotebookEntry = { when: Condition; who: string; where: string; text: string };

/** O que o jogador está tentando fazer; vale a última que servir. */
export type NotebookGoal = { when: Condition; text: string };

export const NOTEBOOK_ENTRIES: NotebookEntry[] = [
  { when: { hasItem: 'Carta da Tia Maria' }, who: 'Tia Maria', where: 'na carta', text: 'Terá que temer nada.' },
  { when: { hasItem: 'Anotações do Orelhão' }, who: 'Meu irmão', where: 'no orelhão', text: 'Se eu não ligar de volta, vem atrás.' },
  { when: { flag: 'cambista_avisou' }, who: 'Um cambista', where: 'na rodoviária', text: 'Botucatu? Lá não tem nada, não.' },
  { when: { flag: 'cambista_contou_de_quem_voltou' }, who: 'Um cambista', where: 'na rodoviária', text: 'Voltou um. Descalço. Foi largando tudo pelo caminho, pra dar tempo.' },
  { when: { flag: 'nair_euforica' }, who: 'Dona Nair', where: 'no ônibus', text: 'Lá não tem nada, meu bem! Nada!' },
  { when: { flag: 'nair_contou_do_irmao' }, who: 'Dona Nair', where: 'no ônibus', text: 'Meu irmão foi lá ver. Achou.' },
  { when: { flag: 'escutou_a_porta' }, who: 'Um papel colado', where: 'numa porta da lanchonete', text: 'Não tem nada aqui.' },
  { when: { flag: 'balconista_contou_do_dono' }, who: 'O balconista', where: 'na parada', text: 'O dono foi ver o que tinha lá. Voltou nada.' },
  { when: { flag: 'motorista_confessou' }, who: 'O motorista', where: 'na parada', text: 'É que lá não tem nada, sabe? Nada!' },
  { when: { flag: 'vendedor_se_perdeu', visited: 'cap1_posto_gasolina' }, who: 'O vendedor', where: 'no posto', text: 'Tem nada lá. Tem nada lá.' },
  { when: { flag: 'carroceiro_falou_da_tia' }, who: 'O carroceiro', where: 'na carroça', text: 'Nada segura ela lá.' },
  { when: { flag: 'cavalo_tem_medo_de_nada' }, who: 'O carroceiro', where: 'sobre o cavalo', text: 'Tem medo de nada.' },
  { when: { flag: 'carroceiro_trouxe_nada' }, who: 'O carroceiro', where: 'na carroça', text: 'Trouxe nada. Pesou.' },
  { when: { visited: 'cap2_enlouqueceu' }, who: 'Tia Maria', where: 'na varanda', text: 'Destrua sem abrir.' },
  { when: { flag: 'mural_rachar' }, who: 'Tia Maria', where: 'num papel dela', text: 'Se rachar, abre.' },
  { when: { hasItem: 'Bilhete dos dois dias' }, who: 'Tia Maria', where: 'num bilhete', text: 'Aguentei dois dias longe dela. Longe não resolve.' },
  { when: { flag: 'cap2_carroceiro_buscava_nada' }, who: 'O carroceiro', where: 'na volta', text: 'Uns moços de São Paulo pagam adiantado.' },
  { when: { flag: 'cap2_sabe_das_paginas' }, who: 'Tia Maria', where: 'no caderno queimado', text: 'As páginas que importavam caíram na sala deles.' },
  { when: { flag: 'cap2_arquivista_contou' }, who: 'O arquivista', where: 'no porão do jornal', text: 'Paravam a frase no meio. Eu terminei uma, de besta.' },
  { when: { flag: 'cap2_sabe_do_domingo' }, who: 'O novo amigo', where: 'na padaria', text: 'No domingo a casa fica vazia.' },
  { when: { flag: 'cap2_leu_as_paginas' }, who: 'Tia Maria', where: 'nas páginas arrancadas', text: 'Se dormiu uma vez, dorme de novo.' },
];

export const NOTEBOOK_GOALS: NotebookGoal[] = [
  { when: {}, text: 'Decidir o que fazer com a carta.' },
  { when: { visited: 'cap1_madrugada_quarto' }, text: 'Arrumar a mochila e sair antes de amanhecer.' },
  { when: { visited: 'cap1_rodoviaria' }, text: 'Embarcar para Botucatu.' },
  { when: { visited: 'cap1_onibus' }, text: 'Chegar ao fim da linha do ônibus.' },
  { when: { visited: 'cap1_delegacia' }, text: 'Encontrar meu irmão. Começar pelo posto no fim da linha.' },
  { when: { visited: 'cap1_posto_gasolina' }, text: 'Achar quem me leve até a vila.' },
  { when: { visited: 'cap1_carroca' }, text: 'Chegar à casa da Tia Maria.' },
  { when: { visited: 'cap1_a_descida' }, text: 'Correr até a casa da tocha.' },
  { when: { visited: 'cap1_casa_da_tocha' }, text: 'Descobrir onde é que eu entrei.' },
  { when: { flag: 'viu_a_casa_acesa' }, text: 'Um rangido nos fundos da casa.' },
  { when: { visited: 'cap2_start' }, text: 'Descobrir o que a tia Maria deixou.' },
  { when: { visited: 'cap2_amanhecer' }, text: 'Sair da vila com a caixa e achar as páginas que a tia Maria perdeu.' },
  { when: { visited: 'cap2_onibus' }, text: 'Descobrir no jornal da tia Maria quem está atrás da caixa e ficou com as páginas dela.' },
  { when: { visited: 'cap2_padaria' }, text: 'Abrir o envelope e chegar perto de alguém que saiba a rua do sobrado.' },
  { when: { visited: 'cap2_tarde' }, text: 'Conseguir a rua do sobrado sem falar da Maria nem da caixa.' },
  { when: { visited: 'cap2_rio' }, text: 'Esconder a caixa e entrar na sede sem ser visto.' },
  { when: { visited: 'cap2_orelhao' }, text: 'Achar na sede as páginas da tia Maria e sair.' },
  { when: { visited: 'cap2_depois' }, text: 'Buscar a caixa antes que acabem os dois dias.' },
  { when: { visited: 'cap2_noticia', hasItem: 'Páginas arrancadas' }, text: 'Descobrir quem já fez a caixa dormir.' },
  { when: { visited: 'cap2_irmao' }, text: 'Saber o que aconteceu com meu irmão.' },
];

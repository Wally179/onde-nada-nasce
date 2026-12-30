/**
 * Mural de pistas do capítulo 2. TEXTOS DE RASCUNHO: vieram das sugestões da Sala de roteiro
 * e ainda não passaram pelo Wallace nem pela Narrativa. Trocar aqui não mexe no motor.
 *
 * Cada cartão aparece quando o fato `mural_<id>` é gravado (efeito `set` de uma cena do storyData.json).
 */

export type MuralGroup = 'O culto' | 'A caixa' | 'Maria' | 'Destruir';

export const MURAL_GROUPS: MuralGroup[] = ['O culto', 'A caixa', 'Maria', 'Destruir'];

export type MuralCard = { id: string; group: MuralGroup; text: string };

/** Uma forma de entender duas pistas. `leads`: a conclusão que essa leitura sustenta. */
export type MuralReading = { id: string; text: string; leads?: string };

export type MuralLink = { id: string; cards: [string, string]; readings: MuralReading[] };

export type MuralConclusion = { id: string; text: string };

export const MURAL_CARDS: MuralCard[] = [
  { id: 'fogo', group: 'Destruir', text: 'Fogo, rio, machado' },
  { id: 'rachar', group: 'Destruir', text: '"Se rachar, abre"' },
  { id: 'despertar', group: 'O culto', text: '"Já começamos o despertar"' },
  { id: 'recorte', group: 'O culto', text: 'Recorte sobre o culto' },
  { id: 'medo', group: 'O culto', text: 'Medo da palavra "nada"' },
  { id: 'fechada', group: 'A caixa', text: 'A caixa fechada' },
  { id: 'lisa', group: 'A caixa', text: 'A caixa ficou lisa' },
  { id: 'respeitou', group: 'Maria', text: '"A caixa me respeitou"' },
];

export const MURAL_LINKS: MuralLink[] = [
  {
    id: 'protege', cards: ['respeitou', 'lisa'], readings: [
      { id: 'protege_me', text: 'Ela me protege.', leads: 'entrar' },
      { id: 'me_escolhe', text: 'Ela está me escolhendo.', leads: 'esconder' },
    ],
  },
  {
    id: 'forca', cards: ['fogo', 'rachar'], readings: [
      { id: 'faltou_forca', text: 'Faltou força.', leads: 'esconder' },
      { id: 'outro_caminho', text: 'Força não é o caminho.', leads: 'inimigo' },
    ],
  },
  {
    id: 'sono', cards: ['despertar', 'fechada'], readings: [
      { id: 'ainda_da', text: 'Ainda dá para matar o que está acordando.', leads: 'esconder' },
      { id: 'alguem_pos', text: 'Alguém pôs aquilo para dormir ali.', leads: 'inimigo' },
    ],
  },
  {
    id: 'cabeca', cards: ['recorte', 'medo'], readings: [
      { id: 'mexem', text: 'Eles mexem com a cabeça das pessoas.' },
    ],
  },
];

export const MURAL_CONCLUSIONS: MuralConclusion[] = [
  { id: 'inimigo', text: 'Vou achar o inimigo disso.' },
  { id: 'entrar', text: 'Vou entrar no meio deles.' },
  { id: 'esconder', text: 'Vou esconder num lugar melhor.' },
];

/** Quem não ligou nada que sustente outra coisa sai com esta, para não errar sem saber. */
export const MURAL_DEFAULT_CONCLUSION = 'inimigo';

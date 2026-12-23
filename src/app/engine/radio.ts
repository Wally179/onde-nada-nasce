/** O rádio da Mecânica: girar o botão até achar a estação dela. Funções puras (o som fica em services/radio-audio.ts). */

export type Station = {
  freq: number;
  kind: 'voz' | 'musica' | 'nada';
  /** O que se ouve quando ela está sintonizada. */
  line: string;
  /** O que a Mecânica comenta. */
  comment: string;
  /** O que toca nela: um MP3 em public/assets/audio/radio, que o jogador pode trocar (veja o LEIA-ME da pasta). */
  file?: string;
};

export const FM_MIN = 88;
export const FM_MAX = 108;
export const FM_STEP = 0.1;
export const FM_START = 88;
/** Quanto tempo é preciso ficar em cima da estação certa. */
export const HOLD_MS = 1200;

/** Distância (MHz) em que uma estação começa a aparecer no chiado. */
const REACH = 0.9;
/** Até aqui ela pega limpa. */
const CLEAR = 0.15;
/** Dicas de quente e frio, da mais perto para a mais longe. */
const HINTS: [number, string][] = [
  [0.9, 'Aí! Devagar agora.'],
  [2.5, 'Tá perto. Eu conheço esse chiado.'],
  [6, 'Hum. Continua.'],
];
const COLD_HINT = 'Isso aí é outra cidade. Volta.';

export const TARGET: Station = {
  freq: 97.3,
  kind: 'musica',
  line: '"...noventa e sete e três, a rádio de quem não consegue dormir..."',
  comment: 'Achou. Não mexe. Não respira.',
};

/** Serve para qualquer música: o jogador pode trocar o arquivo do rádio. */
export const SONG_LINE = '♪ a música entra inteira, sem chiado, até o refrão ♪';

/** O locutor antes da música (maio de 1994: o pai do Romário foi sequestrado no dia 2 e solto no dia 8). */
export const ANNOUNCER_LINES = [
  '"...noventa e sete e três. São Paulo não dorme, e eu também não..."',
  '"...a família do Romário segue esperando notícia do seu Edevair, sequestrado no Rio. Força aí, Baixinho..."',
  '"...e essa vai pra quem ainda tá acordado e é cheio de manias, como canta o Raça Negra."',
];

/** As falas descrevem o assunto, sem citar: servem para qualquer matéria que esteja no arquivo. */
export const STATIONS: Station[] = [
  { freq: 89.5, kind: 'voz', file: '89.5-sequestro.mp3', line: 'Um repórter fala do sequestro do pai do Romário.', comment: 'Notícia, não. Já deu de notícia hoje.' },
  { freq: 92.1, kind: 'voz', file: '92.1-copa.mp3', line: 'Um programa de esporte fala da Copa.', comment: 'A Copa é só em junho. Falam disso desde o Carnaval.' },
  { freq: 95, kind: 'voz', file: '95.0-sequestro.mp3', line: 'Outra rádio, o mesmo sequestro.', comment: 'Coitado do seu Edevair. Passa.' },
  TARGET,
  { freq: 100.7, kind: 'voz', file: '100.7-copa.mp3', line: 'Mais gente discutindo a Seleção.', comment: 'Todo mundo é técnico. Consertar rádio, ninguém quer.' },
  { freq: 104.6, kind: 'nada', line: '(nada, nem chiado)', comment: 'Ué. Nem chiado? Deve ser o capacitor. Passa, passa.' },
];

/** Força do sinal de uma estação nesta frequência, de 0 a 1. */
export function signalOf(station: Station, freq: number): number {
  const distance = Math.abs(station.freq - freq);
  if (distance <= CLEAR) return 1;
  return Math.max(0, 1 - (distance - CLEAR) / (REACH - CLEAR));
}

/** A estação mais forte aqui, ou null se só há chiado. */
export function nearestStation(freq: number): { station: Station; signal: number } | null {
  const [best] = STATIONS.map(station => ({ station, signal: signalOf(station, freq) })).sort((a, b) => b.signal - a.signal);
  return best.signal > 0 ? best : null;
}

export const isTuned = (freq: number): boolean => signalOf(TARGET, freq) === 1;

/** O que a Mecânica diz: comenta a estação que pegou ou avisa se está quente ou frio. */
export function commentFor(freq: number): string {
  const near = nearestStation(freq);
  if (near && near.signal === 1) return near.station.comment;
  const distance = Math.abs(TARGET.freq - freq);
  return HINTS.find(([max]) => distance <= max)?.[1] ?? COLD_HINT;
}

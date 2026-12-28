/**
 * O d20 do jogo: quem age soma o atributo e tenta alcançar a dificuldade. Funções puras.
 * Conforme a sanidade cai, o Vazio apaga os números mais baixos do dado (faces em branco).
 */

export type DiceStat = 'strength' | 'agility' | 'intelligence' | 'charisma';

/** Como a rolagem terminou: conseguiu, conseguiu pagando um preço, falhou, ou o número se apagou. */
export type RollTier = 'sucesso' | 'preco' | 'falha' | 'apagado';

export const DICE_FACES = 20;
export const DC_RISKY = 12;
export const DC_HARD = 16;
export const DC_DESPERATE = 20;
/** Faltar até isto ainda é conseguir, com um preço. */
export const PRICE_MARGIN = 4;
/** Fôlego que quem joga o dado gasta para insistir ou para ajudar. */
export const REROLL_STAMINA = 20;
/** Abaixo desta confiança o companheiro hesita e a dificuldade sobe um degrau. */
export const HESITATION_TRUST = 30;
export const HESITATION_DC = 4;

const BLANKS_BY_SANITY = [
  { upTo: 30, blanks: 4 },
  { upTo: 60, blanks: 2 },
];
const MIN_BLANKS = 1;

export type RollRequest = {
  stat: DiceStat;
  /** Valor do atributo de quem age. */
  bonus: number;
  dc: number;
  /** Sanidade do jogador: decide quantas faces estão apagadas. */
  sanity: number;
};

export type RollOutcome = {
  die: number;
  blanks: number;
  total: number;
  tier: RollTier;
};

export type RollResult = RollRequest & RollOutcome;

/** Quantas faces (de 1 para cima) já não têm número. */
export function blankFaces(sanity: number): number {
  return BLANKS_BY_SANITY.find(b => sanity <= b.upTo)?.blanks ?? MIN_BLANKS;
}

export function judge<R extends RollRequest>(die: number, request: R): R & RollOutcome {
  if (!Number.isInteger(die) || die < 1 || die > DICE_FACES) throw new Error(`Face inválida: ${die}`);
  const blanks = blankFaces(request.sanity);
  const total = die + request.bonus;
  return { ...request, die, blanks, total, tier: tierOf(die, blanks, total, request.dc) };
}

function tierOf(die: number, blanks: number, total: number, dc: number): RollTier {
  if (die <= blanks) return 'apagado';
  if (die === DICE_FACES || total >= dc) return 'sucesso';
  return total >= dc - PRICE_MARGIN ? 'preco' : 'falha';
}

const SEED_MODULUS = 2147483647;
const SEED_STEP = 48271;

export const randomSeed = (): number => 1 + Math.floor(Math.random() * (SEED_MODULUS - 1));

/** Sorteio repetível: a mesma semente dá o mesmo dado, e devolve a semente do dado seguinte. */
export function rollFromSeed(seed: number): { die: number; seed: number } {
  const next = (seed * SEED_STEP) % SEED_MODULUS;
  return { die: rollDie(() => next / SEED_MODULUS), seed: next };
}

export function rollDie(random: () => number = Math.random): number {
  return 1 + Math.floor(random() * DICE_FACES);
}

/** Dá para insistir quando ainda não conseguiu; o que foi apagado não volta. */
export function canReroll(result: RollResult, stamina: number): boolean {
  return (result.tier === 'preco' || result.tier === 'falha') && stamina >= REROLL_STAMINA;
}

/** Palavra que o jogador vê no lugar de uma porcentagem. */
export function riskLabel(dc: number): string {
  if (dc <= DC_RISKY) return 'arriscado';
  return dc <= DC_HARD ? 'difícil' : 'desesperador';
}

export const STAT_LABELS: Record<DiceStat, string> = {
  strength: 'Força', agility: 'Agilidade', intelligence: 'Inteligência', charisma: 'Carisma',
};

export const TIER_LABELS: Record<RollTier, string> = {
  sucesso: 'Conseguiu', preco: 'Conseguiu, com um preço', falha: 'Falhou', apagado: 'O número se apagou',
};

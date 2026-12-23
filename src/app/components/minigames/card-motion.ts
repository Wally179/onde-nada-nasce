import { prefersReducedMotion } from './pixel-stage';

/** O movimento das cartas: sair do baralho, voar para a mesa e ir para quem levou a vaza. */
export const FLY_MS = 340;
export const GATHER_MS = 380;
export const DEAL_STAGGER_MS = 80;
const DEAL_MS = 260;
const EASE_LAND = 'cubic-bezier(0.3, 0, 0.6, 1)';

/** Transformação que põe o elemento em cima de outro lugar da tela. */
function over(el: Element, target: DOMRect): string {
  const own = el.getBoundingClientRect();
  const dx = target.left + target.width / 2 - (own.left + own.width / 2);
  const dy = target.top + target.height / 2 - (own.top + own.height / 2);
  return `translate(${dx}px, ${dy}px) scale(${own.width ? Math.max(0.3, Math.min(1.4, target.width / own.width)) : 1})`;
}

/** A carta sai de `from` e bate na mesa. Com `cover`, ela vem de costas e vira no caminho. */
export function flyIn(card: Element, from: DOMRect, cover: Element | null): void {
  const calm = prefersReducedMotion();
  const spin = calm ? 0 : Math.random() * 24 - 12;
  const start = over(card, from);
  const flips = !!cover && !calm;
  card.animate(
    flips
      ? [{ transform: `${start} rotate(${spin}deg)` }, { transform: `${start.replace(/translate\(([-\d.e]+)px, ([-\d.e]+)px\)/, (_, x, y) => `translate(${x * 0.45}px, ${y * 0.45}px)`)} scaleX(0.05)`, offset: 0.5 }, { transform: 'none' }]
      : [{ transform: `${start} rotate(${spin}deg)` }, { transform: 'none' }],
    { duration: FLY_MS, easing: EASE_LAND },
  );
  if (flips) cover.animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.501 }, { opacity: 0 }], { duration: FLY_MS });
}

/** As cartas saem uma a uma do baralho. Devolve em que instante (ms) cada uma chega. */
export function dealOut(cards: Element[], deck: DOMRect): number[] {
  return cards.map((card, i) => {
    const delay = i * DEAL_STAGGER_MS;
    card.animate(
      [{ transform: over(card, deck), opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: 'none', opacity: 1 }],
      { duration: DEAL_MS, delay, easing: 'ease-out', fill: 'backwards' },
    );
    return delay + DEAL_MS;
  });
}

/** Quem levou puxa as cartas da mesa. */
export function gather(cards: Element[], to: DOMRect): void {
  cards.forEach(card => card.animate(
    [{ transform: 'none', opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: over(card, to), opacity: 0 }],
    { duration: GATHER_MS, easing: 'ease-in', fill: 'forwards' },
  ));
}

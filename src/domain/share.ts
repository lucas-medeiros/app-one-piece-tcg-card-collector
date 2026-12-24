import type { CardSnapshot } from './types';

/** Uma carta numa lista para mandar a alguém. `src` é a miniatura, se houver. */
export interface ShareCard { id: string; snapshot: CardSnapshot; quantity: number; price: number | null; src: string | null }
export interface ShareList { title: string; cards: ShareCard[] }

export const cardsIn = (cards: ShareCard[]) => cards.reduce((n, c) => n + c.quantity, 0);
export const totalOf = (cards: ShareCard[]) => cards.reduce((n, c) => n + (c.price ?? 0) * c.quantity, 0);

/** Total da lista, dizendo quantas cópias ficaram de fora por falta de preço. */
export function totalText(cards: ShareCard[], money: (v: number) => string): string {
  const out = cardsIn(cards.filter((c) => c.price === null));
  return `${money(totalOf(cards))}${out ? `, fora ${out} sem preço` : ''}`;
}
export const priceText = ({ price, quantity }: ShareCard, money: (v: number) => string) => (price === null ? 'sem preço' : `${money(price)}${quantity > 1 ? ' cada' : ''}`);

export function shareText({ title, cards }: ShareList, money: ((v: number) => string) | null, footer: string): string {
  const line = (c: ShareCard) => {
    const { snapshot: s } = c;
    return `${c.quantity}x ${s.code.startsWith('DON') ? '' : `${s.code} `}${s.name}${s.label ? ` (${s.label})` : ''}, ${s.setCode}${money ? `: ${priceText(c, money)}` : ''}`;
  };
  const n = cardsIn(cards);
  return [title, `${n} ${n === 1 ? 'carta' : 'cartas'}${money ? `, ${totalText(cards, money)}` : ''}`, '', ...cards.map(line), ...(money ? ['', footer] : [])].join('\n');
}

export const PER_IMAGE = 30, MAX_IMAGES = 10;
const COLS = 5;

/** Divide em imagens de até 30 cartas: mais do que isso fica ilegível no celular. */
export function imagePages<T>(cards: T[]): T[][] {
  const pages: T[][] = [];
  for (let i = 0; i < cards.length && pages.length < MAX_IMAGES; i += PER_IMAGE) pages.push(cards.slice(i, i + PER_IMAGE));
  return pages;
}

export interface Box { x: number; y: number; width: number; height: number }
/** Lugar de cada carta numa imagem de 1080 pixels. Com poucas cartas, menos colunas e cartas maiores. */
export function imageLayout(count: number, withPrice: boolean) {
  const width = 1080, margin = 40, gap = 18, top = 178, caption = withPrice ? 78 : 50, bottom = 64;
  const cols = Math.max(2, Math.min(COLS, Math.ceil(Math.sqrt(count))));
  const cell = (width - margin * 2 - gap * (cols - 1)) / cols, art = (cell * 88) / 63;
  const rows = Math.ceil(count / cols);
  const boxes: Box[] = Array.from({ length: count }, (_, i) => ({ x: margin + (i % cols) * (cell + gap), y: top + Math.floor(i / cols) * (art + caption + gap), width: cell, height: art }));
  return { width, height: Math.round(top + rows * (art + caption + gap) - gap + bottom), margin, boxes };
}

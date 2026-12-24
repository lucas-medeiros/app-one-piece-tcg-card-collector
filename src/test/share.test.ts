import { describe, expect, it } from 'vitest';
import { cardsIn, imageLayout, imagePages, MAX_IMAGES, PER_IMAGE, shareText, totalOf, type ShareCard } from '../domain/share';

const card = (code: string, quantity: number, price: number | null, label = ''): ShareCard => ({ id: code, snapshot: { code, name: 'Nome Fictício', label, setCode: 'OP91' }, quantity, price, src: null });
const cards = [card('OP91-001', 2, 10, 'SP'), card('DON-9', 1, null)];

describe('texto para compartilhar', () => {
  it('sem preços por padrão', () =>
    expect(shareText({ title: 'Lista', cards }, null, 'Fonte')).toBe('Lista\n3 cartas\n\n2x OP91-001 Nome Fictício (SP), OP91\n1x Nome Fictício, OP91'));
  it('com preços, total e fonte', () =>
    expect(shareText({ title: 'Lista', cards }, (v) => `R$ ${v}`, 'Fonte')).toBe('Lista\n3 cartas, R$ 20, fora 1 sem preço\n\n2x OP91-001 Nome Fictício (SP), OP91: R$ 10 cada\n1x Nome Fictício, OP91: sem preço\n\nFonte'));
  it('soma cópias', () => expect([cardsIn(cards), totalOf(cards)]).toEqual([3, 20]));
});

describe('imagem', () => {
  it('divide em páginas, com limite', () => {
    expect(imagePages(Array.from({ length: 65 }, (_, i) => i)).map((p) => p.length)).toEqual([30, 30, 5]);
    expect(imagePages(Array.from({ length: 999 }, (_, i) => i)).flat()).toHaveLength(PER_IMAGE * MAX_IMAGES);
  });
  it.each([1, 2, 5, 10, 30])('%i cartas cabem sem se sobrepor', (n) => {
    const l = imageLayout(n, true);
    for (const [i, a] of l.boxes.entries()) {
      expect(a.x).toBeGreaterThanOrEqual(l.margin - 0.01);
      expect(a.x + a.width).toBeLessThanOrEqual(l.width - l.margin + 0.01);
      expect(a.y + a.height).toBeLessThan(l.height - 100);
      for (const b of l.boxes.slice(i + 1)) expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    }
  });
});

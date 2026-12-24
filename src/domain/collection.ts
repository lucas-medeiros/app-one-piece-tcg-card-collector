import type { CollectionItem, Settings } from './types';
import type { Entry } from './catalogIndex';

export type ItemDetails = Pick<CollectionItem,
  'quantity' | 'language' | 'finish' | 'condition' | 'grading' | 'pricePaid' | 'currency' | 'acquiredAt' | 'valueBrl' | 'location' | 'note'>;

export const PLAIN: ItemDetails = {
  quantity: 1, language: 'EN', finish: null, condition: 'NM', grading: null, pricePaid: null, currency: 'BRL', acquiredAt: null, valueBrl: null, location: '', note: '',
};

export const snapshotOf = (e: Entry): CollectionItem['snapshot'] =>
  ({ code: e.card.code, name: e.card.name, label: e.printing.label, setCode: e.set.code });

export function newItem(e: Entry, details: Partial<ItemDetails> = {}, now = new Date().toISOString(), id: string = crypto.randomUUID()): CollectionItem {
  return { ...PLAIN, ...details, id, printingId: e.printing.id, snapshot: snapshotOf(e), createdAt: now, updatedAt: now };
}

/** Lote "simples": sem nenhum detalhe preenchido. É nele que o toque rápido soma e subtrai. */
export const isPlain = (i: CollectionItem) =>
  i.language === PLAIN.language && i.finish === null && i.condition === PLAIN.condition && i.grading === null &&
  i.pricePaid === null && i.acquiredAt === null && i.valueBrl === null && i.location === '' && i.note === '';

export interface Owned { total: number; ungraded: number; lots: CollectionItem[] }

export function groupOwned(items: CollectionItem[]): Map<string, Owned> {
  const map = new Map<string, Owned>();
  for (const i of items) {
    const o = map.get(i.printingId) ?? { total: 0, ungraded: 0, lots: [] };
    o.total += i.quantity;
    if (!i.grading) o.ungraded += i.quantity;
    o.lots.push(i);
    map.set(i.printingId, o);
  }
  return map;
}

/** Cópias além das que o usuário quer guardar. Graduadas contam como guardadas, nunca como troca. */
export function spareCopies(o: Owned | undefined, keep: Settings['keepCopies']): number {
  if (!o) return 0;
  const graded = o.total - o.ungraded;
  return Math.max(0, o.ungraded - Math.max(0, keep - graded));
}

export function tradeText(rows: { line: string; spare: number }[]): string {
  return ['Disponíveis para troca', '', ...rows.map((r) => `${r.spare}x ${r.line}`)].join('\n');
}

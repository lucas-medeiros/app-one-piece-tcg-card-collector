import type { Entry } from './catalogIndex';
import type { Binder, BinderSlot } from './types';

export const ROWS = 3;
export const pageSize = (b: Pick<Binder, 'cols'>) => b.cols * ROWS;
export const pageCount = (b: Binder) => b.slots.length / pageSize(b);
export const slotOf = (e: Entry): BinderSlot => ({ printingId: e.printing.id, code: e.card.code, name: e.card.name });

export const newBinder = (name: string, cols: Binder['cols'], now = new Date().toISOString(), id: string = crypto.randomUUID()): Binder =>
  ({ id, name, cols, slots: Array(cols * ROWS).fill(null), createdAt: now, updatedAt: now });

const padded = (slots: Binder['slots'], size: number) => {
  const pages = Math.max(1, Math.ceil(slots.length / size));
  return [...slots, ...Array<null>(pages * size - slots.length).fill(null)];
};
const used = (slots: Binder['slots']) => slots.findLastIndex((s) => s !== null) + 1;

export function setSlot(b: Binder, at: number, slot: BinderSlot | null): Binder {
  return { ...b, slots: b.slots.with(at, slot) };
}

/** Leva a carta para outro bolso; se ele estiver ocupado, as duas trocam de lugar. */
export function swapSlots(b: Binder, from: number, to: number): Binder {
  return { ...b, slots: b.slots.with(from, b.slots[to]!).with(to, b.slots[from]!) };
}

export const addPage = (b: Binder): Binder => ({ ...b, slots: [...b.slots, ...Array<null>(pageSize(b)).fill(null)] });

/** Tira a página inteira, com as cartas que estiverem nela. A pasta nunca fica sem página. */
export function removePage(b: Binder, page: number): Binder {
  const n = pageSize(b);
  return { ...b, slots: padded([...b.slots.slice(0, page * n), ...b.slots.slice((page + 1) * n)], n) };
}

/** Acrescenta cartas depois da última ocupada, criando as páginas que faltarem. */
export function appendSlots(b: Binder, cards: BinderSlot[]): Binder {
  return { ...b, slots: padded([...b.slots.slice(0, used(b.slots)), ...cards, ...b.slots.slice(used(b.slots) + cards.length)], pageSize(b)) };
}

/** Trocar 3x3 por 4x3 (ou o contrário) mantém a sequência das cartas e corta só páginas vazias do fim. */
export function changeLayout(b: Binder, cols: Binder['cols']): Binder {
  return cols === b.cols ? b : { ...b, cols, slots: padded(b.slots.slice(0, used(b.slots)), cols * ROWS) };
}

export const nextEmpty = (b: Binder, from: number) => {
  const after = b.slots.findIndex((s, i) => s === null && i >= from);
  return after >= 0 ? after : b.slots.indexOf(null);
};

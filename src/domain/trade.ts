import type { Entry } from './catalogIndex';
import { isPlain, type Owned } from './collection';
import type { CollectionItem, Finish, Language } from './types';
import { convert, quote, type Pricing } from './value';

/** Uma carta na mesa. `agreedBrl` é o valor por cópia combinado só para esta troca. */
export interface TradeLine { id: string; finish: Finish | null; language: Language; quantity: number; agreedBrl: number | null }
export interface TradeSide { lines: TradeLine[]; cashBrl: number | null }
export type SideName = 'give' | 'get';
export type Trade = Record<SideName, TradeSide>;

export const MAX_COPIES = 999;
export const emptyTrade = (): Trade => ({ give: { lines: [], cashBrl: null }, get: { lines: [], cashBrl: null } });
export const isEmpty = (t: Trade) => (['give', 'get'] as const).every((s) => !t[s].lines.length && !t[s].cashBrl);
export const copiesOf = (side: TradeSide, id?: string) => side.lines.reduce((n, l) => n + (id === undefined || l.id === id ? l.quantity : 0), 0);

const same = <T, V>(list: T[], f: (x: T) => V): V | undefined => (list.length && list.every((x) => f(x) === f(list[0]!)) ? f(list[0]!) : undefined);

/** Linha nova. Do lado que sai, herda o que todos os lotes da carta têm em comum: acabamento, idioma e valor próprio. */
export function lineFor(e: Entry, owned?: Owned): TradeLine {
  const lots = owned?.lots ?? [];
  return { id: e.printing.id, quantity: 1, language: same(lots, (l) => l.language) ?? 'EN', finish: same(lots, (l) => l.finish) ?? null, agreedBrl: same(lots, (l) => l.valueBrl) ?? null };
}

export function addCopy(side: TradeSide, line: TradeLine): TradeSide {
  const at = side.lines.findIndex((l) => l.id === line.id && l.finish === line.finish);
  if (at < 0) return { ...side, lines: [...side.lines, line] };
  return editLine(side, at, { quantity: side.lines[at]!.quantity + line.quantity });
}

/** Tira uma cópia da linha mais recente dessa carta. */
export function takeCopy(side: TradeSide, id: string): TradeSide {
  const at = side.lines.findLastIndex((l) => l.id === id);
  return at < 0 ? side : editLine(side, at, { quantity: side.lines[at]!.quantity - 1 });
}

/** Quantidade zero remove a linha. */
export const editLine = (side: TradeSide, at: number, patch: Partial<TradeLine>): TradeSide => ({
  ...side, lines: side.lines.flatMap((l, i) => {
    if (i !== at) return [l];
    const next = { ...l, ...patch };
    return next.quantity > 0 ? [{ ...next, quantity: Math.min(MAX_COPIES, next.quantity) }] : [];
  }),
});

/** Valor por cópia, na moeda de exibição. A fonte só cobre a versão em inglês: japonesa sem valor combinado fica sem preço. */
export function lineValue(p: Pricing, l: TradeLine): number | null {
  if (l.agreedBrl !== null) return convert(l.agreedBrl, 'BRL', p);
  return l.language === 'EN' ? quote(p, l.id, l.finish)?.value ?? null : null;
}

export interface SideTotal { value: number; cards: number; unpriced: number; cashMissing: boolean }

export function sideTotal(p: Pricing, side: TradeSide): SideTotal {
  const cash = side.cashBrl === null ? 0 : convert(side.cashBrl, 'BRL', p);
  const t: SideTotal = { value: cash ?? 0, cards: 0, unpriced: 0, cashMissing: cash === null };
  for (const l of side.lines) {
    const v = lineValue(p, l);
    t.cards += l.quantity;
    if (v === null) t.unpriced += l.quantity;
    else t.value += v * l.quantity;
  }
  // Em centavos, como aparece na tela: a diferença e o percentual saem dos mesmos números que a pessoa vê.
  t.value = Math.round(t.value * 100) / 100;
  return t;
}

export interface Balance {
  give: SideTotal;
  get: SideTotal;
  /** Positivo quando a pessoa recebe mais do que dá. Já arredondado em centavos. */
  diff: number;
  /** Diferença sobre o que ela dá; null se um dos lados não tem valor ou falta algum preço. */
  pct: number | null;
  /** Falta preço em algum item, então a diferença não é confiável. */
  partial: boolean;
}

export function balance(p: Pricing, t: Trade): Balance {
  const give = sideTotal(p, t.give), get = sideTotal(p, t.get);
  const diff = Math.round((get.value - give.value) * 100) / 100 || 0, partial = [give, get].some((s) => s.unpriced > 0 || s.cashMissing);
  return { give, get, diff, pct: !partial && give.value > 0 && get.value > 0 ? (diff / give.value) * 100 : null, partial };
}

/** De quais lotes sai cada carta. `choice`: há mais de um jeito, e a pessoa precisa confirmar a sugestão. */
export interface Outgoing { id: string; need: number; have: number; lots: CollectionItem[]; take: Record<string, number>; choice: boolean }

/**
 * Sugere os lotes de que sai o que foi dado: primeiro o acabamento e o idioma da troca, depois os sem detalhes, e graduadas só por último.
 * Se todas as cópias saem, ou só há um lote, não há o que escolher.
 */
export function outgoing(side: TradeSide, owned: ReadonlyMap<string, Owned>): Outgoing[] {
  return [...Map.groupBy(side.lines, (l) => l.id)].map(([id, lines]) => {
    const o = owned.get(id), lots = o?.lots ?? [], have = o?.total ?? 0, need = lines.reduce((n, l) => n + l.quantity, 0);
    const take: Record<string, number> = {};
    for (const l of lines) {
      const far = (i: CollectionItem) => (i.grading ? 8 : 0) + (i.language === l.language ? 0 : 4) + (i.finish === l.finish ? 0 : 2) + (isPlain(i) ? 0 : 1);
      let left = l.quantity;
      for (const i of lots.toSorted((a, b) => far(a) - far(b))) {
        const n = Math.min(left, i.quantity - (take[i.id] ?? 0));
        if (n > 0) { take[i.id] = (take[i.id] ?? 0) + n; left -= n; }
      }
    }
    return { id, need, have, lots: lots.toSorted((a, b) => (take[b.id] ?? 0) - (take[a.id] ?? 0)), take, choice: lots.length > 1 && need < have };
  });
}

export const taken = (take: Record<string, number>) => Object.values(take).reduce((n, q) => n + q, 0);

/** Resumo para mandar à outra pessoa. */
export function tradeSummary(p: Pricing, t: Trade, nameOf: (id: string) => string, money: (v: number) => string, footer: string): string {
  const b = balance(p, t);
  const block = (title: string, side: TradeSide, total: SideTotal) => [
    `${title}: ${money(total.value)}`,
    ...side.lines.map((l) => {
      const v = lineValue(p, l);
      return `${l.quantity}x ${nameOf(l.id)}${l.finish === 'foil' ? ' foil' : ''}${l.language === 'JP' ? ' (japonesa)' : ''}: ${v === null ? 'sem preço' : `${money(v)}${l.quantity > 1 ? ' cada' : ''}`}`;
    }),
    ...(side.cashBrl ? [`Dinheiro: ${money(convert(side.cashBrl, 'BRL', p) ?? 0)}`] : []),
  ];
  const verdict = b.diff === 0 ? 'Valores iguais' : `Diferença: ${money(Math.abs(b.diff))} ${b.diff > 0 ? 'a meu favor' : 'a seu favor'}`;
  return ['Proposta de troca', '', ...block('Dou', t.give, b.give), '', ...block('Recebo', t.get, b.get), '', `${verdict}${b.partial ? ' (faltam preços)' : ''}`, footer].join('\n');
}

/** Lê o rascunho guardado e ignora o que não vale mais. */
export function parseTrade(text: string | null, exists: (id: string) => boolean): Trade {
  const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  const side = (raw: Partial<TradeSide> | undefined): TradeSide => ({
    cashBrl: amount(raw?.cashBrl) || null,
    lines: (Array.isArray(raw?.lines) ? raw.lines : []).flatMap((l: Partial<TradeLine> | null) =>
      l && typeof l.id === 'string' && exists(l.id) && Number.isInteger(l.quantity) && l.quantity! > 0 && l.quantity! <= MAX_COPIES
        ? [{ id: l.id, quantity: l.quantity!, finish: l.finish === 'normal' || l.finish === 'foil' ? l.finish : null, language: l.language === 'JP' ? 'JP' as const : 'EN' as const, agreedBrl: amount(l.agreedBrl) }] : []),
  });
  try {
    const raw = JSON.parse(text ?? '{}') as Partial<Trade> | null;
    return { give: side(raw?.give), get: side(raw?.get) };
  } catch { return emptyTrade(); }
}

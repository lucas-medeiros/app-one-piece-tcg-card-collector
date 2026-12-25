import type { Entry } from './catalogIndex';
import type { Finish, OpenedCard, Opening } from './types';
import { convert, quote, type Pricing } from './value';
import { snapshotOf } from './collection';

/** Cartas a somar (quantidade positiva) ou tirar (negativa) de uma abertura. */
export interface PulledCard { entry: Entry; finish: Finish | null; quantity: number }

export const copiesIn = (o: Pick<Opening, 'cards'>, printingId?: string) =>
  o.cards.reduce((n, c) => n + (printingId === undefined || c.printingId === printingId ? c.quantity : 0), 0);

/** Preço do momento em dólar, a moeda da fonte: é ele que fica guardado como valor do dia. */
export const dayPrice = (p: Pricing, id: string, finish: Finish | null) => quote({ ...p, currency: 'USD' }, id, finish)?.value ?? null;

/**
 * Soma ou tira cópias de uma carta. Somar em outro dia faz a média dos preços, para o total do dia continuar certo.
 * Tirar mais do que há tira só o que há.
 */
export function changeCards(cards: OpenedCard[], { entry, finish, quantity }: PulledCard, usd: number | null): OpenedCard[] {
  const id = entry.printing.id, at = cards.findIndex((c) => c.printingId === id && c.finish === finish);
  if (at < 0) return quantity > 0 ? [...cards, { printingId: id, finish, snapshot: snapshotOf(entry), quantity, usd }] : cards;
  const old = cards[at]!, total = old.quantity + quantity;
  if (total <= 0) return cards.toSpliced(at, 1);
  const mean = quantity > 0 && usd !== null && old.usd !== null ? (old.usd * old.quantity + usd * quantity) / total : old.usd ?? (quantity > 0 ? usd : null);
  return cards.with(at, { ...old, quantity: total, usd: mean });
}

export interface OpeningResult {
  /** Tudo o que foi pago pelos produtos abertos; null sem preço pago ou sem câmbio. */
  cost: number | null;
  /** Valor das cartas aos preços de quando foram anotadas, pelo câmbio da abertura. */
  atOpening: number;
  now: number;
  copies: number;
  /** Cópias sem preço hoje. */
  unpriced: number;
  /** Hoje menos custo; null sem custo ou sem nenhuma carta anotada. */
  gain: number | null;
  /** Quanto os mesmos produtos valeriam hoje, fechados. */
  closed: number | null;
}

export function openingResult(o: Opening, p: Pricing): OpeningResult {
  const at = { currency: p.currency, rate: o.usdBrl ?? p.rate };
  const cost = o.pricePaid === null ? null : convert(o.pricePaid * o.quantity, o.currency, at);
  const r: OpeningResult = { cost, atOpening: 0, now: 0, copies: 0, unpriced: 0, gain: null, closed: null };
  for (const c of o.cards) {
    r.copies += c.quantity;
    r.atOpening += (convert(c.usd ?? 0, 'USD', at) ?? 0) * c.quantity;
    const q = quote(p, c.printingId, c.finish);
    if (q) r.now += q.value * c.quantity; else r.unpriced += c.quantity;
  }
  if (cost !== null && r.copies) r.gain = r.now - cost;
  const closed = quote(p, o.productId);
  if (closed) r.closed = closed.value * o.quantity;
  return r;
}

export interface OpeningsSummary { cost: number; now: number; gain: number; counted: number; left: number }

/** Soma só as aberturas com preço pago e cartas anotadas: as outras dariam um resultado falso. */
export function summarizeOpenings(list: Opening[], p: Pricing): OpeningsSummary {
  const t: OpeningsSummary = { cost: 0, now: 0, gain: 0, counted: 0, left: 0 };
  for (const o of list) {
    const r = openingResult(o, p);
    if (r.gain === null) { t.left++; continue; }
    t.cost += r.cost!;
    t.now += r.now;
    t.gain += r.gain;
    t.counted++;
  }
  return t;
}

export const openingsByDate = (list: Opening[]) => list.toSorted((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

/** Quantas cópias saíram de cada raridade; variantes especiais contam à parte, pela variante. */
export function pullCounts(o: Pick<Opening, 'cards'>, byId: ReadonlyMap<string, Entry>, rarities: readonly string[], variant: Record<string, string>): [string, number][] {
  const names = [...rarities, ...Object.values(variant)], count = new Map<string, number>();
  for (const c of o.cards) {
    const e = byId.get(c.printingId);
    if (!e) continue;
    const name = e.printing.kind === 'base' ? e.printing.rarity : variant[e.printing.kind]!;
    count.set(name, (count.get(name) ?? 0) + c.quantity);
  }
  const rank = (n: string) => { const i = names.indexOf(n); return i < 0 ? names.length : i; };
  return [...count].sort(([a], [b]) => rank(a) - rank(b));
}

/** Num código com várias impressões, a do set do produto aberto é a mais provável. */
export const fromSet = (options: Entry[], setId: string | null) => { const own = options.filter((e) => e.set.id === setId); return own.length ? own : options; };

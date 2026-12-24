import type { CollectionItem, Currency, Finish, PortfolioDay, PriceFile, PriceHistory, SealedItem, WishlistItem } from './types';
import { priceOf } from './money';

/** Tudo o que define quanto uma carta vale na tela. `currency` já é a moeda possível: sem câmbio, nunca é BRL. */
export interface Pricing { prices: PriceFile; manual: ReadonlyMap<string, number>; rate: number | null; currency: Currency }

export const pricingFor = (prices: PriceFile, manual: ReadonlyMap<string, number>, rate: number | null, preferred: Currency): Pricing =>
  ({ prices, manual, rate, currency: rate ? preferred : 'USD' });

/** null quando falta câmbio: melhor não mostrar do que inventar. */
export function convert(value: number, from: Currency, p: Pick<Pricing, 'rate' | 'currency'>): number | null {
  if (from === p.currency) return value;
  if (!p.rate) return null;
  return from === 'USD' ? value * p.rate : value / p.rate;
}

export interface Quote { value: number; source: 'market' | 'manual' | 'lot' }

/** Preço de uma impressão ou produto selado, na moeda de exibição. O informado à mão vence o de mercado. */
export function quote(p: Pricing, id: string, finish: Finish | null = null): Quote | null {
  const manual = p.manual.get(id);
  const raw = manual ?? priceOf(p.prices, id, finish);
  if (raw === null) return null;
  const value = convert(raw, manual === undefined ? 'USD' : 'BRL', p);
  return value === null ? null : { value, source: manual === undefined ? 'market' : 'manual' };
}

/** Valor de cada cópia de um lote. A fonte só cobre a versão em inglês, então japonesa sem valor próprio fica sem preço. */
export function quoteLot(p: Pricing, i: CollectionItem): Quote | null {
  if (i.valueBrl !== null) {
    const value = convert(i.valueBrl, 'BRL', p);
    return value === null ? null : { value, source: 'lot' };
  }
  return i.language === 'EN' ? quote(p, i.printingId, i.finish) : null;
}

export interface Summary {
  copies: number;
  value: number;
  /** Quanto foi pago, somando só as cópias com preço informado. */
  cost: number;
  copiesWithCost: number;
  /** Valor menos custo, só das cópias que têm os dois: comparar totais incompletos daria um lucro falso. */
  gain: number;
  gainBase: number;
  copiesInGain: number;
  unpriced: number;
  /** Graduadas avaliadas pelo preço da carta sem graduação. */
  gradedAtRaw: number;
}

export function summarize(p: Pricing, items: CollectionItem[], sealed: SealedItem[]): Summary {
  const s: Summary = { copies: 0, value: 0, cost: 0, copiesWithCost: 0, gain: 0, gainBase: 0, copiesInGain: 0, unpriced: 0, gradedAtRaw: 0 };
  const add = (l: Pick<CollectionItem, 'quantity' | 'pricePaid' | 'currency'>, q: Quote | null) => {
    s.copies += l.quantity;
    if (q) s.value += q.value * l.quantity;
    else s.unpriced += l.quantity;
    const paid = l.pricePaid === null ? null : convert(l.pricePaid, l.currency, p);
    if (paid === null) return;
    s.cost += paid * l.quantity;
    s.copiesWithCost += l.quantity;
    if (!q) return;
    s.gain += (q.value - paid) * l.quantity;
    s.gainBase += paid * l.quantity;
    s.copiesInGain += l.quantity;
  };
  for (const i of items) {
    const q = quoteLot(p, i);
    if (i.grading && q?.source === 'market') s.gradedAtRaw += i.quantity;
    add(i, q);
  }
  for (const i of sealed) add(i, quote(p, i.productId));
  return s;
}

/** Retrato do dia, nas duas moedas. */
export function portfolioDay(date: string, p: Pricing, items: CollectionItem[], sealed: SealedItem[]): PortfolioDay {
  const usd = summarize({ ...p, currency: 'USD' }, items, sealed);
  const brl = p.rate ? summarize({ ...p, currency: 'BRL' }, items, sealed) : null;
  return { date, usd: usd.value, brl: brl?.value ?? null, costUsd: usd.cost, costBrl: brl?.cost ?? null, copies: usd.copies };
}

export interface Holding { id: string; finish: Finish | null; quantity: number; unit: number; total: number }

/** Posições da coleção somadas por impressão e acabamento, da mais valiosa para a menos (por cópia). */
export function topHoldings(p: Pricing, items: CollectionItem[], limit: number): Holding[] {
  const map = new Map<string, Holding>();
  for (const i of items) {
    const q = quoteLot(p, i);
    if (!q) continue;
    const key = `${i.printingId}|${i.finish}|${q.value}`;
    const h = map.get(key) ?? { id: i.printingId, finish: i.finish, quantity: 0, unit: q.value, total: 0 };
    h.quantity += i.quantity;
    h.total += q.value * i.quantity;
    map.set(key, h);
  }
  return [...map.values()].sort((a, b) => b.unit - a.unit || b.total - a.total).slice(0, limit);
}

export const seriesOf = (h: PriceHistory, id: string, finish: Finish | null) => (finish === 'foil' ? h.values[`${id}|foil`] : undefined) ?? h.values[id];

const DAY = 86_400_000;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b.slice(0, 10)) - Date.parse(a.slice(0, 10))) / DAY);

/** Ponto do histórico mais próximo de N dias atrás; -1 se não houver nenhum razoavelmente perto. */
export function historyIndex(h: PriceHistory, today: string, days: number): number {
  let best = -1, gap = Math.max(2, days * 0.35);
  h.dates.forEach((d, i) => {
    const g = Math.abs(daysBetween(d, today) - days);
    if (g < gap) { gap = g; best = i; }
  });
  return best;
}

export interface Mover { id: string; finish: Finish | null; quantity: number; before: number; now: number; change: number; pct: number }

/** Altas e baixas das cartas da coleção no período, pelo efeito no total. Usa o câmbio de hoje nas duas pontas: mede a carta, não o dólar. */
export function movers(p: Pricing, items: CollectionItem[], h: PriceHistory, days: number): { up: Mover[]; down: Mover[]; since: string | null } {
  const at = historyIndex(h, p.prices.updatedAt, days);
  if (at < 0) return { up: [], down: [], since: null };
  const map = new Map<string, Mover>();
  for (const i of items) {
    const q = quoteLot(p, i);
    const past = seriesOf(h, i.printingId, i.finish)?.[at];
    if (q?.source !== 'market' || !past) continue;
    const key = `${i.printingId}|${i.finish}`;
    const before = convert(past, 'USD', p)!;
    const m = map.get(key) ?? { id: i.printingId, finish: i.finish, quantity: 0, before, now: q.value, change: q.value - before, pct: (q.value / before - 1) * 100 };
    m.quantity += i.quantity;
    map.set(key, m);
  }
  const all = [...map.values()].filter((m) => Math.abs(m.change) >= 0.005);
  const effect = (m: Mover) => m.change * m.quantity;
  return { up: all.filter((m) => m.change > 0).sort((a, b) => effect(b) - effect(a)), down: all.filter((m) => m.change < 0).sort((a, b) => effect(a) - effect(b)), since: h.dates[at]! };
}

/** Buracos repetem o preço anterior; antes do primeiro preço conhecido, vale o primeiro. Assim a linha só mexe quando um preço muda. */
export function fillGaps(values: (number | null)[]): number[] | null {
  let last = values.find((v) => v !== null) ?? null;
  if (last === null) return null;
  return values.map((v) => (last = v ?? last!));
}

export interface Point { date: string; value: number }

/** Preços passados de uma impressão, terminando no preço atual. `fixedRate`: câmbio informado à mão vale para todas as datas. */
export function priceSeries(p: Pricing, h: PriceHistory, id: string, finish: Finish | null, fixedRate: boolean): Point[] {
  const now = priceOf(p.prices, id, finish);
  const past = seriesOf(h, id, finish);
  if (now === null || !past) return [];
  const points = past.flatMap((v, i) => (v === null ? [] : [{ date: h.dates[i]!, value: v * rateAt(p, h, i, fixedRate) }]));
  return points.length ? [...points, { date: p.prices.updatedAt.slice(0, 10), value: convert(now, 'USD', p)! }] : [];
}

/** Quanto a coleção de hoje valeria em cada data do histórico. Valores informados à mão ficam constantes. */
export function pastValue(p: Pricing, items: CollectionItem[], sealed: SealedItem[], h: PriceHistory, fixedRate: boolean): Point[] {
  const totals = h.dates.map(() => 0);
  let now = 0;
  const add = (id: string, finish: Finish | null, quantity: number, q: Quote | null) => {
    if (!q) return;
    now += q.value * quantity;
    const past = q.source === 'market' ? fillGaps(seriesOf(h, id, finish) ?? []) : null;
    const usd = q.source === 'market' ? priceOf(p.prices, id, finish)! : 0;
    totals.forEach((_, i) => { totals[i]! += (q.source === 'market' ? (past?.[i] ?? usd) * rateAt(p, h, i, fixedRate) : q.value) * quantity; });
  };
  for (const i of items) add(i.printingId, i.finish, i.quantity, quoteLot(p, i));
  for (const i of sealed) add(i.productId, null, i.quantity, quote(p, i.productId));
  return now ? [...totals.map((value, i) => ({ date: h.dates[i]!, value })), { date: p.prices.updatedAt.slice(0, 10), value: now }] : [];
}

const rateAt = (p: Pricing, h: PriceHistory, i: number, fixed: boolean) => (p.currency === 'USD' ? 1 : ((fixed ? null : h.usdBrl[i]) ?? p.rate!));

/** Preço-alvo atingido: o preço atual está no alvo ou abaixo dele. */
export function targetHit(p: Pricing, w: WishlistItem): boolean {
  const target = w.targetPrice === null ? null : convert(w.targetPrice, w.currency, p);
  const now = quote(p, w.printingId);
  return target !== null && now !== null && now.value <= target + 1e-9;
}

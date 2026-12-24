import type { Sale } from './types';
import { convert, type Pricing } from './value';

/** Em que moeda mostrar, e o câmbio de reserva para vendas registradas sem um. */
type Display = Pick<Pricing, 'rate' | 'currency'>;

export interface SaleResult { net: number; cost: number | null; gain: number | null }

/** Líquido, custo e lucro de uma venda, pelo câmbio guardado nela. null se faltar câmbio para converter. */
export function saleResult(s: Pick<Sale, 'price' | 'fees' | 'currency' | 'usdBrl' | 'lot'>, p: Display): SaleResult | null {
  const at = { currency: p.currency, rate: s.usdBrl ?? p.rate }, n = s.lot.quantity;
  const net = convert(s.price * n - s.fees, s.currency, at);
  if (net === null) return null;
  const paid = s.lot.pricePaid === null ? null : convert(s.lot.pricePaid * n, s.lot.currency, at);
  return { net, cost: paid, gain: paid === null ? null : net - paid };
}

export interface SalesSummary {
  copies: number;
  /** Tudo o que entrou, já sem as taxas. */
  net: number;
  /** Lucro e custo só das vendas com preço pago informado: sem ele, a venda inteira pareceria lucro. */
  gain: number;
  cost: number;
  copiesInGain: number;
  /** Vendas fora da soma por falta de câmbio. */
  unconverted: number;
}

export function summarizeSales(sales: Sale[], p: Display): SalesSummary {
  const t: SalesSummary = { copies: 0, net: 0, gain: 0, cost: 0, copiesInGain: 0, unconverted: 0 };
  for (const s of sales) {
    const r = saleResult(s, p), n = s.lot.quantity;
    t.copies += n;
    if (!r) { t.unconverted++; continue; }
    t.net += r.net;
    if (r.gain === null) continue;
    t.gain += r.gain;
    t.cost += r.cost!;
    t.copiesInGain += n;
  }
  return t;
}

/** Mais recente primeiro; no mesmo dia, a última registrada. */
export const salesByDate = (sales: Sale[]) => sales.toSorted((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
export const saleYears = (sales: Sale[]) => [...new Set(sales.map((s) => s.date.slice(0, 4)))].sort().reverse();

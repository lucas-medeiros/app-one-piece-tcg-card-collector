import type { Currency, Finish, PriceFile } from './types';

/** Preço de uma impressão. Sem acabamento definido, usa o normal e, na falta dele, o foil. */
export function priceOf(prices: PriceFile | null, printingId: string, finish: Finish | null = null): number | null {
  const v = prices?.values[printingId];
  if (!v) return null;
  return (finish ? v[finish] : undefined) ?? v.normal ?? v.foil ?? null;
}

/** Converte para a moeda preferida; sem câmbio informado, devolve em dólar em vez de inventar um valor. */
export function toPreferred(usd: number, currency: Currency, usdBrl: number | null): { value: number; currency: Currency } {
  return currency === 'BRL' && usdBrl ? { value: usd * usdBrl, currency: 'BRL' } : { value: usd, currency: 'USD' };
}

export const formatMoney = (value: number, currency: Currency) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(value);

/** Aceita "1.234,56", "1234,56", "1234.56" e "1.234" (milhar, como se escreve no Brasil). */
export function parseDecimal(s: string): number | null {
  const t = s.trim().replace(/^(?:R\$|US\$|\$)\s*/, '');
  if (!/^\d[\d.,]*$/.test(t)) return null;
  const n = Number(t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '').replace(',', '.') : t);
  return Number.isFinite(n) ? n : null;
}

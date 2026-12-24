import type { Currency, Finish, PriceFile } from './types';

/** Preço de uma impressão. Sem acabamento definido, usa o normal e, na falta dele, o foil. */
export function priceOf(prices: PriceFile | null, printingId: string, finish: Finish | null = null): number | null {
  const v = prices?.values[printingId];
  if (!v) return null;
  return (finish ? v[finish] : undefined) ?? v.normal ?? v.foil ?? null;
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

/** Rótulos de um eixo: todos no mesmo estilo, com só as casas que o passo exige, para dois rótulos nunca ficarem iguais. */
export function formatAxis(ticks: number[], currency: Currency): string[] {
  const step = ticks.length > 1 ? ticks[1]! - ticks[0]! : 1;
  const compact = Math.max(...ticks.map(Math.abs)) >= 10_000;
  const unit = Math.max(...ticks.map(Math.abs)) >= 1_000_000 ? 1_000_000 : 1000;
  const shown = compact ? step / unit : step;
  const digits = Number.isInteger(+shown.toFixed(6)) ? 0 : compact && Number.isInteger(+(shown * 10).toFixed(6)) ? 1 : 2;
  const f = new Intl.NumberFormat('pt-BR', { style: 'currency', currency, notation: compact ? 'compact' : 'standard', minimumFractionDigits: compact ? 0 : digits, maximumFractionDigits: digits });
  return ticks.map((t) => f.format(t));
}

export const formatPct = (pct: number) => `${pct > 0 ? '+' : ''}${pct.toLocaleString('pt-BR', { maximumFractionDigits: Math.abs(pct) < 10 ? 1 : 0 })}%`;

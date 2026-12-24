import { useCallback } from 'react';
import { useApp } from '../data/store';
import { formatAxis, formatMoney, formatPct } from '../domain/money';
import { quote } from '../domain/value';
import type { Finish } from '../domain/types';

/** Formatação na moeda de exibição e preço de uma impressão ou produto. */
export function useMoney() {
  const { pricing, settings, stored } = useApp();
  const { currency, rate } = pricing;
  const format = (v: number) => formatMoney(v, currency);
  // Estável entre renderizações: o gráfico refaz a geometria quando esta função muda.
  const axis = useCallback((ticks: number[]) => formatAxis(ticks, currency), [currency]);
  return {
    format, currency, axis,
    signed: (v: number) => `${v > 0 ? '+' : ''}${format(v)}`,
    pct: formatPct,
    priceOf: (id: string, finish: Finish | null = null) => {
      const q = quote(pricing, id, finish);
      return q && { ...q, text: format(q.value), usd: currency === 'BRL' && rate && q.source === 'market' ? formatMoney(q.value / rate, 'USD') : null };
    },
    fixedRate: settings.usdBrl !== null,
    fx: stored.manifest.fx,
  };
}

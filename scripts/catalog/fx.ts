/** Câmbio PTAX (venda), do serviço público de dados abertos do Banco Central. Uma chamada traz o período inteiro. */
import type { FxRate } from '../../src/domain/types';

export const FX_SOURCE = 'PTAX, Banco Central';
const API = 'https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@i,dataFinalCotacao=@f)';

export interface DayRate { date: string; usdBrl: number }

const br = (d: Date) => { const [y, m, day] = d.toISOString().slice(0, 10).split('-'); return `${m}-${day}-${y}`; };

export function parsePtax(body: unknown): DayRate[] {
  const rows = (body as { value?: { cotacaoVenda?: unknown; dataHoraCotacao?: unknown }[] } | null)?.value;
  if (!Array.isArray(rows)) throw new Error('resposta inesperada do Banco Central');
  return rows
    .flatMap((r) => (typeof r.cotacaoVenda === 'number' && r.cotacaoVenda > 0 && typeof r.dataHoraCotacao === 'string' ? [{ date: r.dataHoraCotacao.slice(0, 10), usdBrl: r.cotacaoVenda }] : []))
    .sort((a, b) => a.date.localeCompare(b.date));
}

export async function downloadRates(days: number, now = new Date()): Promise<DayRate[]> {
  const from = new Date(now.getTime() - days * 86_400_000);
  const url = `${API}?@i='${br(from)}'&@f='${br(now)}'&$format=json&$select=cotacaoVenda,dataHoraCotacao&$top=1000`;
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return parsePtax(await r.json());
    } catch (e) {
      if (attempt === 3) throw e;
      await new Promise((ok) => setTimeout(ok, attempt * 2000));
    }
  }
}

/** Fim de semana e feriado não têm cotação: vale a do último dia útil, até uma semana antes. */
export function rateOn(rates: DayRate[], date: string): number | null {
  const r = rates.findLast((x) => x.date <= date);
  return r && Date.parse(date) - Date.parse(r.date) <= 7 * 86_400_000 ? r.usdBrl : null;
}

export const latestFx = (rates: DayRate[]): FxRate | undefined => {
  const r = rates.at(-1);
  return r && { usdBrl: r.usdBrl, date: r.date, source: FX_SOURCE };
};

import { describe, expect, it } from 'vitest';
import { addPage, appendSlots, changeLayout, newBinder, nextEmpty, pageCount, removePage, setSlot, swapSlots } from '../domain/binder';
import { indexCatalog } from '../domain/catalogIndex';
import { newItem, type ItemDetails } from '../domain/collection';
import type { SealedItem, WishlistItem } from '../domain/types';
import { convert, fillGaps, historyIndex, movers, pastValue, portfolioDay, priceSeries, pricingFor, quote, quoteLot, summarize, targetHit, topHoldings } from '../domain/value';
import { sampleCatalog, sampleHistory as h, samplePrices } from './sample';

const ix = indexCatalog(sampleCatalog);
const item = (id: string, d: Partial<ItemDetails> = {}) => newItem(ix.byId.get(id)!, d);
const box = (over: Partial<SealedItem> = {}): SealedItem => ({ id: 's', productId: 'x:301', snapshot: { name: '', setCode: '' }, quantity: 1, pricePaid: null, currency: 'BRL', acquiredAt: null, location: '', note: '', createdAt: '', updatedAt: '', ...over });
const none = new Map<string, number>();
const brl = pricingFor(samplePrices, none, 5, 'BRL'), usd = pricingFor(samplePrices, none, 5, 'USD'), noRate = pricingFor(samplePrices, none, null, 'BRL');

describe('preço', () => {
  it('converte nos dois sentidos e nunca inventa câmbio', () => {
    expect([convert(10, 'USD', brl), convert(10, 'BRL', usd), convert(10, 'BRL', brl), convert(10, 'BRL', noRate)]).toEqual([50, 2, 10, null]);
    expect(noRate.currency).toBe('USD');
  });
  it('o informado à mão vence o de mercado', () => {
    const p = pricingFor(samplePrices, new Map([['x:101', 30]]), 5, 'BRL');
    expect(quote(p, 'x:101')).toEqual({ value: 30, source: 'manual' });
    expect(quote({ ...p, currency: 'USD' }, 'x:101')!.value).toBe(6);
    expect(quote(p, 'x:102')).toEqual({ value: 100, source: 'market' });
    expect(quote(p, 'x:104')).toBeNull();
  });
  it('valor do lote vence tudo; japonesa sem valor próprio fica sem preço', () => {
    expect(quoteLot(brl, item('x:101', { valueBrl: 77 }))).toEqual({ value: 77, source: 'lot' });
    expect(quoteLot(brl, item('x:101', { language: 'JP' }))).toBeNull();
    expect(quoteLot(brl, item('x:103', { finish: 'foil' }))!.value).toBe(10);
  });
});

describe('resumo', () => {
  it('lucro só compara cópias com custo e preço', () => {
    const s = summarize(brl, [
      item('x:101', { quantity: 2, pricePaid: 3 }), // vale 5, pagou 3
      item('x:102', { pricePaid: 30, currency: 'USD' }), // vale 100, pagou 150
      item('x:103', { quantity: 4 }), // vale 2,50, sem custo
      item('x:104', { pricePaid: 8 }), // sem preço
    ], [box({ quantity: 2, pricePaid: 400 })]); // vale 500, pagou 400
    expect(s).toEqual({ copies: 10, value: 10 + 100 + 10 + 1000, cost: 6 + 150 + 8 + 800, copiesWithCost: 6, gain: 4 - 50 + 200, gainBase: 956, copiesInGain: 5, unpriced: 1, gradedAtRaw: 0 });
  });
  it('avisa das graduadas avaliadas como carta comum', () => {
    const grading = { company: 'PSA', grade: 10 } as const;
    expect(summarize(brl, [item('x:101', { grading, quantity: 2 }), item('x:101', { grading, valueBrl: 900 })], []).gradedAtRaw).toBe(2);
  });
  it('sem câmbio, o retrato do dia guarda só dólar', () => {
    expect(portfolioDay('2099-01-01', noRate, [item('x:101', { pricePaid: 3 })], [])).toEqual({ date: '2099-01-01', usd: 1, brl: null, costUsd: 0, costBrl: null, copies: 1 });
    expect(portfolioDay('2099-01-01', usd, [item('x:101', { pricePaid: 3 })], [])).toMatchObject({ usd: 1, brl: 5, costUsd: 0.6, costBrl: 3 });
  });
  it('ordena as mais valiosas por cópia e junta lotes iguais', () => {
    const top = topHoldings(brl, [item('x:101', { quantity: 90 }), item('x:102'), item('x:102', { note: 'outra' }), item('x:102', { valueBrl: 800 }), item('x:104')], 2);
    expect(top.map((t) => [t.id, t.quantity, t.unit, t.total])).toEqual([['x:102', 1, 800, 800], ['x:102', 2, 100, 200]]);
  });
});

describe('histórico', () => {
  it('acha a data mais próxima do período, se houver uma perto', () => {
    expect([7, 30, 1, 90].map((d) => historyIndex(h, '2099-01-01T20:00:00Z', d))).toEqual([1, 0, 2, -1]);
  });
  it('altas e baixas medem só a carta, com o câmbio de hoje', () => {
    const r = movers(brl, [item('x:101', { quantity: 3 }), item('x:102'), item('x:103'), item('x:101', { valueBrl: 1 }), item('x:101', { language: 'JP' })], h, 7);
    expect(r.since).toBe('2098-12-25');
    expect(r.up.map((m) => [m.id, m.quantity, m.before, m.now, Math.round(m.pct)])).toEqual([['x:101', 3, 4, 5, 25]]);
    expect(r.down.map((m) => [m.id, m.change])).toEqual([['x:102', -50]]);
    expect(movers(brl, [item('x:102')], h, 30)).toMatchObject({ up: [], down: [] }); // sem preço naquela data
    expect(movers(brl, [], h, 365).since).toBeNull();
  });
  it('preenche buracos sem criar saltos', () => {
    expect(fillGaps([null, 2, null, 3])).toEqual([2, 2, 2, 3]);
    expect(fillGaps([null, null])).toBeNull();
  });
  it('usa o câmbio de cada data, ou o informado à mão em todas', () => {
    expect(priceSeries(brl, h, 'x:101', null, false).map((p) => p.value)).toEqual([2, 4, 5, 5]);
    expect(priceSeries(brl, h, 'x:101', null, true).map((p) => p.value)).toEqual([2.5, 4, 5, 5]);
    expect(priceSeries(usd, h, 'x:103', 'foil', false)).toEqual([{ date: '2098-12-02', value: 1 }, { date: '2098-12-31', value: 2 }, { date: '2099-01-01', value: 2 }]);
    expect(priceSeries(usd, h, 'x:104', null, false)).toEqual([]);
  });
  it('refaz o valor da coleção de hoje em cada data', () => {
    const points = pastValue(usd, [item('x:101', { quantity: 2 }), item('x:102'), item('x:201'), item('x:104')], [box()], h, false);
    // 2×x:101 + x:102 (30 antes do 1º preço) + x:201 sem histórico (0,10 constante) + caixa
    expect(points.map((p) => +p.value.toFixed(2))).toEqual([1 + 30 + 0.1 + 90, 1.6 + 30 + 0.1 + 95, 2 + 25 + 0.1 + 100, 2 + 20 + 0.1 + 100]);
    expect(pastValue(brl, [item('x:101', { valueBrl: 40 })], [], h, false).map((p) => p.value)).toEqual([40, 40, 40, 40]);
    expect(pastValue(usd, [], [], h, false)).toEqual([]);
  });
});

describe('desejos', () => {
  const wish = (targetPrice: number | null, currency: 'BRL' | 'USD' = 'BRL', printingId = 'x:101'): WishlistItem => ({ printingId, snapshot: { code: '', name: '', label: '', setCode: '' }, priority: 2, targetPrice, currency, note: '', createdAt: '' });
  it('avisa quando o preço chega ao alvo, em qualquer moeda', () => {
    expect([wish(5), wish(4.99), wish(1, 'USD'), wish(0.9, 'USD'), wish(null), wish(99, 'BRL', 'x:104')].map((w) => targetHit(brl, w))).toEqual([true, false, true, false, false, false]);
    expect(targetHit(noRate, wish(99))).toBe(false);
  });
});

describe('pastas', () => {
  const c = (n: number) => ({ printingId: `p${n}`, code: `c${n}`, name: '' });
  const ids = (b: { slots: ({ printingId: string } | null)[] }) => b.slots.map((s) => s?.printingId ?? '-').join('');
  const b = newBinder('A', 3);
  it('acrescenta depois da última carta e cria as páginas necessárias', () => {
    const x = appendSlots(setSlot(b, 3, c(0)), Array.from({ length: 6 }, (_, i) => c(i + 1)));
    expect(pageCount(x)).toBe(2);
    expect(ids(x)).toBe('---p0p1p2p3p4p5p6--------');
    expect(pageCount(appendSlots(b, Array.from({ length: 9 }, (_, i) => c(i))))).toBe(1);
  });
  it('troca de lugar com bolso ocupado e move para vazio', () => {
    const x = setSlot(setSlot(b, 0, c(1)), 1, c(2));
    expect(ids(swapSlots(x, 0, 1)).slice(0, 4)).toBe('p2p1');
    expect(ids(swapSlots(x, 0, 2))).toBe('-p2p1------');
  });
  it('muda de 3x3 para 4x3 e volta sem perder cartas nem a ordem', () => {
    const x = appendSlots(b, Array.from({ length: 14 }, (_, i) => c(i)));
    const y = changeLayout(x, 4);
    expect([pageCount(x), pageCount(y), y.slots.length]).toEqual([2, 2, 24]);
    expect(changeLayout(y, 3).slots).toEqual(x.slots);
  });
  it('tira uma página e nunca fica sem nenhuma', () => {
    const x = setSlot(addPage(b), 9, c(1));
    expect(ids(removePage(x, 0))).toBe('p1--------');
    expect(removePage(b, 0).slots).toHaveLength(9);
  });
  it('acha o próximo bolso vazio, voltando ao começo se preciso', () => {
    const x = setSlot(b, 8, c(1));
    expect([nextEmpty(x, 3), nextEmpty(x, 8)]).toEqual([3, 0]);
    expect(nextEmpty(appendSlots(b, Array.from({ length: 9 }, (_, i) => c(i))), 0)).toBe(-1);
  });
});

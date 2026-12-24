import { describe, expect, it } from 'vitest';
import { indexCatalog } from '../domain/catalogIndex';
import { groupOwned, newItem, type ItemDetails } from '../domain/collection';
import { formatMoney } from '../domain/money';
import { addCopy, balance, copiesOf, editLine, emptyTrade, isEmpty, lineFor, lineValue, parseTrade, takeCopy, tradeSummary, type Trade, type TradeLine } from '../domain/trade';
import { pricingFor } from '../domain/value';
import { sampleCatalog, samplePrices } from './sample';

const ix = indexCatalog(sampleCatalog);
const entry = (id: string) => ix.byId.get(id)!;
const none = new Map<string, number>();
const brl = pricingFor(samplePrices, none, 5, 'BRL'), usd = pricingFor(samplePrices, none, 5, 'USD'), noRate = pricingFor(samplePrices, none, null, 'BRL');
const line = (id: string, over: Partial<TradeLine> = {}): TradeLine => ({ ...lineFor(entry(id)), ...over });
const trade = (give: TradeLine[], get: TradeLine[], cashGive: number | null = null, cashGet: number | null = null): Trade => ({ give: { lines: give, cashBrl: cashGive }, get: { lines: get, cashBrl: cashGet } });
const owned = (id: string, ...lots: Partial<ItemDetails>[]) => groupOwned(lots.map((d) => newItem(entry(id), d))).get(id);

describe('comparação', () => {
  it('soma os dois lados e mostra quem leva a diferença', () => {
    // dá 2 x R$ 5; recebe R$ 100
    const b = balance(brl, trade([line('x:101', { quantity: 2 })], [line('x:102')]));
    expect([b.give.value, b.get.value, b.diff, b.pct, b.partial]).toEqual([10, 100, 90, 900, false]);
    expect(balance(brl, trade([line('x:102')], [line('x:101')])).diff).toBe(-95);
  });
  it('dinheiro entra na conta e fecha a diferença', () => {
    expect(balance(brl, trade([line('x:101')], [line('x:102')], 95)).diff).toBe(0);
    expect(balance(usd, trade([line('x:101')], [], null, 5)).diff).toBe(0);
  });
  it('carta sem preço marca a comparação como parcial', () => {
    const b = balance(brl, trade([line('x:101')], [line('x:104', { quantity: 3 }), line('x:101')]));
    expect([b.get.unpriced, b.get.cards, b.partial, b.diff]).toEqual([3, 4, true, 0]);
  });
  it('percentual só existe com valor nos dois lados e sem preço faltando', () => {
    expect(balance(brl, trade([], [line('x:101')])).pct).toBeNull();
    expect(balance(brl, trade([line('x:101')], [])).pct).toBeNull();
    expect(balance(brl, trade([line('x:101')], [line('x:101'), line('x:104')])).pct).toBeNull();
  });
  it('usa os mesmos centavos que aparecem na tela', () => {
    const b = balance(pricingFor(samplePrices, none, 5.678, 'BRL'), trade([line('x:101')], [line('x:101', { quantity: 2 })]));
    expect([b.give.value, b.get.value, b.diff]).toEqual([5.68, 11.36, 5.68]);
  });
  it('sobra de ponto flutuante não vira diferença', () => {
    const b = balance(brl, trade([line('x:101', { quantity: 3, agreedBrl: 0.1 })], [line('x:101', { agreedBrl: 0.3 })]));
    expect(Object.is(b.diff, 0)).toBe(true);
  });
  it('sem câmbio, valores em reais não são ignorados em silêncio', () => {
    expect(balance(noRate, trade([], [], 10)).partial).toBe(true);
    expect(lineValue(noRate, line('x:101', { agreedBrl: 9 }))).toBeNull();
  });
});

describe('valor de cada carta', () => {
  it('combinado vence o mercado; acabamento muda o preço; japonesa não usa preço em inglês', () => {
    expect(lineValue(brl, line('x:101', { agreedBrl: 7 }))).toBe(7);
    expect(lineValue(brl, line('x:101', { agreedBrl: 0 }))).toBe(0);
    expect(lineValue(brl, line('x:103', { finish: 'foil' }))).toBe(10);
    expect(lineValue(brl, line('x:101', { language: 'JP' }))).toBeNull();
  });
  it('carta da coleção traz acabamento, idioma e valor próprio, se os lotes concordam', () => {
    expect(lineFor(entry('x:103'), owned('x:103', { finish: 'foil', valueBrl: 80 }))).toMatchObject({ finish: 'foil', agreedBrl: 80 });
    expect(lineFor(entry('x:101'), owned('x:101', { language: 'JP' })).language).toBe('JP');
    expect(lineFor(entry('x:103'), owned('x:103', { finish: 'foil', valueBrl: 80 }, {}))).toMatchObject({ finish: null, agreedBrl: null });
  });
});

describe('montar a troca', () => {
  it('soma na mesma linha, e abre outra para acabamento diferente', () => {
    let s = addCopy(addCopy(emptyTrade().give, line('x:103')), line('x:103'));
    expect(s.lines.map((l) => l.quantity)).toEqual([2]);
    s = addCopy(editLine(s, 0, { finish: 'foil' }), line('x:103'));
    expect(s.lines.map((l) => [l.finish, l.quantity])).toEqual([['foil', 2], [null, 1]]);
    expect(copiesOf(s, 'x:103')).toBe(3);
    s = takeCopy(s, 'x:103');
    expect(s.lines).toHaveLength(1);
    expect(takeCopy(s, 'x:101')).toBe(s);
  });
  it('quantidade zero tira a linha', () => expect(editLine(trade([line('x:101')], []).give, 0, { quantity: 0 }).lines).toEqual([]));
});

describe('resumo e rascunho', () => {
  const t = trade([line('x:101', { quantity: 2 }), line('x:104')], [line('x:103', { finish: 'foil' })], null, 20);
  it('texto tem os dois lados, o dinheiro e o aviso de preço faltando', () => {
    const text = tradeSummary(brl, t, (id) => entry(id).card.code, (v) => formatMoney(v, 'BRL').replace(/\s/g, ' '), 'Fonte');
    expect(text.split('\n')).toEqual(['Proposta de troca', '', 'Dou: R$ 10,00', '2x OP91-001: R$ 5,00 cada', '1x OP91-003: sem preço', '', 'Recebo: R$ 30,00', '1x OP91-002 foil: R$ 10,00', 'Dinheiro: R$ 20,00', '', 'Diferença: R$ 20,00 a meu favor (faltam preços)', 'Fonte']);
  });
  it('rascunho volta igual e descarta o que não vale mais', () => {
    const exists = (id: string) => ix.byId.has(id);
    expect(parseTrade(JSON.stringify(t), exists)).toEqual(t);
    expect(isEmpty(parseTrade(null, exists))).toBe(true);
    expect(isEmpty(parseTrade('{quebrado', exists))).toBe(true);
    expect(isEmpty(parseTrade('null', exists))).toBe(true);
    expect(parseTrade('{"give":{"cashBrl":-5,"lines":[{"id":"sumiu","quantity":1},{"id":"x:101","quantity":-1},null,{"id":"x:101","quantity":1,"finish":"?","agreedBrl":"x"}]}}', exists)).toEqual(trade([line('x:101')], []));
  });
});

import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CollectionDb } from '../data/db';
import { CollectionRepo } from '../data/collectionRepo';
import { indexCatalog } from '../domain/catalogIndex';
import { newItem, snapshotOf, type ItemDetails } from '../domain/collection';
import { completion } from '../domain/completion';
import { progressFor, type Mode } from '../domain/progress';
import { saleResult, salesByDate, saleYears, summarizeSales } from '../domain/sales';
import type { Sale, SaleTerms } from '../domain/types';
import { pricingFor } from '../domain/value';
import { sampleCatalog, samplePrices } from './sample';

const ix = indexCatalog(sampleCatalog);
const none = new Map<string, number>();
const brl = pricingFor(samplePrices, none, 6, 'BRL'), usd = pricingFor(samplePrices, none, 6, 'USD'), noRate = pricingFor(samplePrices, none, null, 'BRL');
const terms: SaleTerms = { price: 100, currency: 'BRL', fees: 10, date: '2099-03-02', note: '' };
const lot = (d: Partial<ItemDetails>) => newItem(ix.byId.get('x:101')!, d);
const sale = (d: Partial<ItemDetails> = {}, over: Partial<SaleTerms> & { usdBrl?: number | null; createdAt?: string } = {}): Sale =>
  ({ id: crypto.randomUUID(), kind: 'card', lot: lot({ quantity: 2, pricePaid: 60, currency: 'BRL', ...d }), ...terms, usdBrl: 5, createdAt: '2099-03-02', updatedAt: '2099-03-02', ...over }) as Sale;

describe('lucro das vendas', () => {
  it('desconta custo das cópias vendidas e taxas da venda toda', () => {
    expect(saleResult(sale(), brl)).toEqual({ net: 190, cost: 120, gain: 70 });
    expect(saleResult(sale({}, { price: 50 }), brl)!.gain).toBe(-30);
  });
  it('sem preço pago não inventa lucro; preço pago zero é custo zero', () => {
    expect(saleResult(sale({ pricePaid: null }), brl)).toEqual({ net: 190, cost: null, gain: null });
    expect(saleResult(sale({ pricePaid: 0 }), brl)!.gain).toBe(190);
  });
  it('usa o câmbio guardado na venda, não o de hoje', () => {
    // comprada a US$ 10, venda registrada com o dólar a 5
    expect(saleResult(sale({ pricePaid: 10, currency: 'USD' }), brl)).toEqual({ net: 190, cost: 100, gain: 90 });
    expect(saleResult(sale(), usd)).toEqual({ net: 38, cost: 24, gain: 14 });
  });
  it('sem câmbio na venda, usa o atual; sem nenhum, não mostra', () => {
    expect(saleResult(sale({ pricePaid: 10, currency: 'USD' }, { usdBrl: null }), brl)!.cost).toBe(120);
    expect(saleResult(sale({}, { usdBrl: null }), noRate)).toBeNull();
  });
  it('soma o lucro só de quem tem custo e conta o que ficou de fora', () => {
    expect(summarizeSales([sale(), sale({ pricePaid: null, quantity: 1 }), sale({}, { usdBrl: 5 })], brl)).toEqual({ copies: 5, net: 470, gain: 140, cost: 240, copiesInGain: 4, unconverted: 0 });
    expect(summarizeSales([sale({}, { usdBrl: null })], noRate)).toMatchObject({ copies: 2, net: 0, unconverted: 1 });
  });
  it('ordena por data e depois por registro', () => {
    const l = [sale({}, { date: '2098-01-01' }), sale({}, { createdAt: '2099-03-02T10' }), sale({}, { createdAt: '2099-03-02T11' })];
    expect(salesByDate(l)).toEqual([l[2], l[1], l[0]]);
    expect(saleYears(l)).toEqual(['2099', '2098']);
  });
});

describe('gravação da venda', () => {
  let repo: CollectionRepo, db: CollectionDb, n = 0;
  beforeEach(() => { db = new CollectionDb(`vendas-${++n}`); repo = new CollectionRepo(db); });

  it('tira só as cópias vendidas e guarda o lote', async () => {
    const l = lot({ quantity: 3, pricePaid: 60, condition: 'LP' });
    await db.items.add(l);
    const s = await repo.sell('card', l.id, 2, terms, 5);
    expect((await db.items.toArray()).map((i) => i.quantity)).toEqual([1]);
    expect(await repo.sales()).toEqual([s]);
    expect(s).toMatchObject({ kind: 'card', usdBrl: 5, lot: { id: l.id, quantity: 2, pricePaid: 60, condition: 'LP' } });
  });
  it('vender tudo tira o lote; desfazer devolve igual', async () => {
    const l = lot({ quantity: 2, note: 'x' });
    await db.items.add(l);
    const s = await repo.sell('card', l.id, 2, terms, null);
    expect(await db.items.count()).toBe(0);
    await repo.undoSale(s.id);
    expect(await db.items.toArray()).toEqual([{ ...l, updatedAt: expect.any(String) }]);
    expect(await repo.sales()).toEqual([]);
  });
  it('desfazer soma no lote que sobrou, sem perder o que mudou nele', async () => {
    const l = lot({ quantity: 3 });
    await db.items.add(l);
    const a = await repo.sell('card', l.id, 1, terms, 5), b = await repo.sell('card', l.id, 1, terms, 5);
    await repo.undoSale(a.id);
    expect((await db.items.toArray()).map((i) => i.quantity)).toEqual([2]);
    await db.items.update(l.id, { condition: 'HP' });
    await repo.undoSale(b.id);
    expect((await db.items.toArray()).map((i) => [i.condition, i.quantity]).sort()).toEqual([['HP', 2], ['NM', 1]]);
  });
  it('recusa mais do que há no lote e não grava nada', async () => {
    const l = lot({ quantity: 1 });
    await db.items.add(l);
    await expect(repo.sell('card', l.id, 2, terms, 5)).rejects.toThrow(/não tem essa quantidade/);
    await expect(repo.sell('card', 'sumiu', 1, terms, 5)).rejects.toThrow();
    expect([await db.items.count(), await db.sales.count()]).toEqual([1, 0]);
  });
  it('vende selado e corrige os termos sem mexer na coleção', async () => {
    const now = '2099-01-01T00:00:00Z';
    await db.sealed.add({ id: 's', productId: 'x:301', snapshot: { name: 'Caixa', setCode: 'OP91' }, quantity: 2, pricePaid: 400, currency: 'BRL', acquiredAt: null, location: '', note: '', createdAt: now, updatedAt: now });
    const s = await repo.sell('sealed', 's', 1, terms, 5);
    await repo.editSale(s.id, { ...terms, price: 500, fees: 0 });
    expect((await db.sealed.get('s'))!.quantity).toBe(1);
    expect(saleResult((await repo.sales())[0]!, brl)!.gain).toBe(100);
  });
});

describe('custo para completar o set', () => {
  const set = ix.setById.get('x:1')!, entries = ix.bySet.get('x:1')!;
  const run = (mode: Mode, owned: string[], p = brl) => completion(p, mode, entries, progressFor(mode, set, entries, new Set(owned)));
  it('no básico conta a variante mais barata de cada código que falta', () => {
    const c = run('basic', []);
    expect(c.rows.map((r) => [r.entry.printing.id, r.unit])).toEqual([['x:103', 3], ['x:101', 6], ['x:104', null]]);
    expect([c.cost, c.unpriced]).toEqual([9, 1]);
  });
  it('ter qualquer variante tira o código da conta do básico', () => {
    expect(run('basic', ['x:102']).cost).toBe(3);
  });
  it('escolhe a alternativa quando ela é a mais barata ou a única com preço', () => {
    const manual = pricingFor(samplePrices, new Map([['x:102', 1]]), 6, 'BRL');
    expect(run('basic', [], manual).rows[0]).toMatchObject({ entry: { printing: { id: 'x:102' } }, unit: 1 });
  });
  it('no master soma cada impressão e deixa as sem preço de fora', () => {
    const c = run('master', ['x:101']);
    expect(c.rows.map((r) => r.unit)).toEqual([3, 120, null, null, null]);
    expect([c.cost, c.unpriced, c.heavy]).toEqual([123, 3, null]);
  });
  it('set completo custa zero', () => expect(run('master', entries.map((e) => e.printing.id))).toMatchObject({ rows: [], cost: 0 }));
});

describe('desejos em bloco', () => {
  it('não mexe em desejo que já existia', async () => {
    const db = new CollectionDb('desejos-bloco'), repo = new CollectionRepo(db);
    const wish = (id: string, note: string) => ({ printingId: id, snapshot: snapshotOf(ix.byId.get(id)!), priority: 2 as const, targetPrice: null, currency: 'BRL' as const, note, createdAt: '2099' });
    await db.wishlist.add({ ...wish('x:101', 'meu'), targetPrice: 5 });
    await repo.addWishes([wish('x:101', 'bloco'), wish('x:104', 'bloco')]);
    expect((await db.wishlist.toArray()).map((w) => [w.printingId, w.note, w.targetPrice])).toEqual([['x:101', 'meu', 5], ['x:104', 'bloco', null]]);
  });
});

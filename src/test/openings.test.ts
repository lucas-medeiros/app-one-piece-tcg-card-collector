import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { CollectionDb } from '../data/db';
import { CollectionRepo } from '../data/collectionRepo';
import { indexCatalog } from '../domain/catalogIndex';
import { changeCards, copiesIn, dayPrice, fromSet, openingResult, openingsByDate, pullCounts, splitCost, splitState, summarizeOpenings } from '../domain/openings';
import type { Finish, OpenedCard, Opening, OpeningTerms, SealedItem } from '../domain/types';
import { pricingFor } from '../domain/value';
import { sampleCatalog, samplePrices } from './sample';

const ix = indexCatalog(sampleCatalog);
const entry = (id: string) => ix.byId.get(id)!;
const none = new Map<string, number>();
const brl = pricingFor(samplePrices, none, 6, 'BRL'), usd = pricingFor(samplePrices, none, 6, 'USD'), noRate = pricingFor(samplePrices, none, null, 'BRL');
const terms: OpeningTerms = { pricePaid: 100, currency: 'BRL', date: '2099-03-02', note: '' };
const pulled = (id: string, quantity: number, price: number | null, finish: Finish | null = null): OpenedCard => changeCards([], { entry: entry(id), finish, quantity }, price)[0]!;
const opening = (over: Partial<Opening> = {}): Opening =>
  ({ id: 'a', productId: 'x:301', snapshot: { name: 'Caixa', setCode: 'OP91' }, quantity: 1, ...terms, usdBrl: 5, collect: true, sealed: null, cards: [], createdAt: '2099-03-02', updatedAt: '2099-03-02', ...over });

describe('cartas da abertura', () => {
  it('soma cópias iguais, separa acabamentos e não fica negativa', () => {
    let c = changeCards([], { entry: entry('x:103'), finish: null, quantity: 2 }, 0.5);
    c = changeCards(c, { entry: entry('x:103'), finish: 'foil', quantity: 1 }, 2);
    c = changeCards(c, { entry: entry('x:103'), finish: null, quantity: 1 }, 0.5);
    expect(c.map((x) => [x.finish, x.quantity, x.usd])).toEqual([[null, 3, 0.5], ['foil', 1, 2]]);
    expect([copiesIn({ cards: c }), copiesIn({ cards: c }, 'x:101')]).toEqual([4, 0]);
    expect(changeCards(c, { entry: entry('x:103'), finish: null, quantity: -9 }, 0.5)).toHaveLength(1);
    expect(changeCards(c, { entry: entry('x:101'), finish: null, quantity: -1 }, 1)).toBe(c);
  });
  it('anotar em outro dia faz a média do preço; tirar não a muda', () => {
    const c = changeCards([pulled('x:101', 1, 1)], { entry: entry('x:101'), finish: null, quantity: 3 }, 2);
    expect(c[0]!.usd).toBe(1.75);
    expect(changeCards(c, { entry: entry('x:101'), finish: null, quantity: -2 }, 9)[0]).toMatchObject({ quantity: 2, usd: 1.75 });
    expect(changeCards([pulled('x:101', 1, null)], { entry: entry('x:101'), finish: null, quantity: 1 }, 2)[0]!.usd).toBe(2);
  });
  it('guarda o preço do dia em dólar, inclusive o informado em reais', () => {
    expect([dayPrice(brl, 'x:103', 'foil'), dayPrice(noRate, 'x:101', null), dayPrice(brl, 'x:104', null)]).toEqual([2, 1, null]);
    expect(dayPrice(pricingFor(samplePrices, new Map([['x:104', 12]]), 6, 'BRL'), 'x:104', null)).toBe(2);
  });
});

describe('resultado', () => {
  const o = opening({ cards: [pulled('x:101', 2, 0.5), pulled('x:102', 1, 10), pulled('x:104', 3, null)] });
  it('compara o custo com o valor de hoje e mostra o do dia', () => {
    // hoje: 2 x US$ 1 + US$ 20 a 6; no dia: US$ 11 a 5
    expect(openingResult(o, brl)).toEqual({ cost: 100, atOpening: 55, now: 132, copies: 6, unpriced: 3, gain: 32, closed: 600 });
    expect(openingResult(o, usd)).toMatchObject({ cost: 20, atOpening: 11, now: 22, gain: 2 });
  });
  it('custo é por unidade aberta', () => expect(openingResult({ ...o, quantity: 3 }, brl)).toMatchObject({ cost: 300, closed: 1800 }));
  it('sem preço pago ou sem cartas não há resultado', () => {
    expect(openingResult({ ...o, pricePaid: null }, brl)).toMatchObject({ cost: null, gain: null, now: 132 });
    expect(openingResult(opening(), brl).gain).toBeNull();
    expect(openingResult({ ...o, pricePaid: 0 }, brl).gain).toBe(132);
  });
  it('soma só as que têm resultado', () => {
    expect(summarizeOpenings([o, { ...o, id: 'b' }, opening(), { ...o, pricePaid: null }], brl)).toEqual({ cost: 200, now: 264, gain: 64, counted: 2, left: 2 });
  });
  it('mais recente primeiro', () => {
    const l = [opening({ date: '2098-01-01' }), opening({ createdAt: '1' }), opening({ createdAt: '2' })];
    expect(openingsByDate(l)).toEqual([l[2], l[1], l[0]]);
  });
  it('conta por raridade, com variantes à parte', () => {
    expect(pullCounts({ cards: [...o.cards, pulled('x:105', 1, null)] }, ix.byId, ['L', 'R'], { parallel: 'Alternativa', sp: 'SP' })).toEqual([['L', 2], ['R', 3], ['Alternativa', 1], ['SP', 1]]);
  });
  it('prefere as impressões do set aberto', () => {
    const all = ix.byCode.get('OP91-002')!;
    expect(fromSet(all, 'x:2').map((e) => e.printing.id)).toEqual(['x:202']);
    expect(fromSet(all, 'x:9')).toBe(all);
  });
});

describe('gravação', () => {
  let repo: CollectionRepo, db: CollectionDb, n = 0;
  const now = '2099-01-01T00:00:00Z';
  const lot: SealedItem = { id: 's', productId: 'x:301', snapshot: { name: 'Caixa', setCode: 'OP91' }, quantity: 2, pricePaid: 400, currency: 'BRL', acquiredAt: null, location: '', note: '', createdAt: now, updatedAt: now };
  const start = (lotId: string | null, quantity = 1, collect = true) => repo.openSealed({ productId: 'x:301', snapshot: lot.snapshot, quantity, collect }, terms, 5, lotId);
  const card = (id: string, quantity: number, finish: Finish | null = null, price: number | null = 1) => ({ entry: entry(id), finish, quantity, usd: price });
  const total = async (id: string) => (await repo.all()).filter((i) => i.printingId === id).reduce((q, i) => q + i.quantity, 0);
  beforeEach(async () => { db = new CollectionDb(`aberturas-${++n}`); repo = new CollectionRepo(db); await db.sealed.add(lot); });

  it('tira o produto dos selados e guarda de onde saiu', async () => {
    const o = await start('s');
    expect([(await db.sealed.get('s'))!.quantity, o.sealed?.quantity, o.usdBrl]).toEqual([1, 1, 5]);
    await expect(start('s', 2)).rejects.toThrow(/não tem essa quantidade/);
    expect((await repo.openings()).length).toBe(1);
    await start('s');
    expect(await db.sealed.count()).toBe(0);
  });
  it('produto fora dos selados não mexe neles', async () => {
    expect((await start(null, 3)).sealed).toBeNull();
    expect((await db.sealed.get('s'))!.quantity).toBe(2);
  });
  it('carta anotada entra na coleção; tirar da abertura tira da coleção', async () => {
    const o = await start(null);
    await repo.quickAdd(entry('x:101'), 5);
    await repo.changeOpening(o.id, [card('x:101', 2), card('x:103', 1, 'foil')]);
    expect([await total('x:101'), await total('x:103'), (await db.items.count())]).toEqual([7, 1, 2]);
    expect(await repo.changeOpening(o.id, [card('x:101', -1), card('x:103', -1, 'foil')])).toBe(0);
    expect([await total('x:101'), await total('x:103')]).toEqual([6, 0]);
    expect((await repo.openings())[0]!.cards.map((c) => [c.printingId, c.quantity])).toEqual([['x:101', 1]]);
  });
  it('toques seguidos não se perdem', async () => {
    const o = await start(null);
    await Promise.all(Array.from({ length: 5 }, () => repo.changeOpening(o.id, [card('x:101', 1)])));
    expect([await total('x:101'), copiesIn((await repo.openings())[0]!)]).toEqual([5, 5]);
  });
  it('cópia que ganhou detalhes continua na coleção, e o app avisa', async () => {
    const o = await start(null);
    await repo.changeOpening(o.id, [card('x:101', 1)]);
    await db.items.toCollection().modify({ location: 'Pasta' });
    expect(await repo.changeOpening(o.id, [card('x:101', -1)])).toBe(1);
    expect([await total('x:101'), copiesIn((await repo.openings())[0]!)]).toEqual([1, 0]);
  });
  it('trocar o acabamento não duplica a cópia, mesmo se ela tem detalhes', async () => {
    const o = await start(null);
    await repo.changeOpening(o.id, [card('x:103', 2)]);
    await repo.changeOpening(o.id, [card('x:103', -2), card('x:103', 2, 'foil')]);
    expect((await repo.all()).map((i) => [i.finish, i.quantity])).toEqual([['foil', 2]]);
    await db.items.toCollection().modify({ note: 'x' });
    await repo.changeOpening(o.id, [card('x:103', -2, 'foil'), card('x:103', 2, 'normal')]);
    expect(await total('x:103')).toBe(2);
  });
  it('sem "pôr na coleção", só anota', async () => {
    const o = await start(null, 1, false);
    await repo.changeOpening(o.id, [card('x:101', 2)]);
    expect(await repo.changeOpening(o.id, [card('x:101', -1)])).toBe(0);
    expect([await db.items.count(), copiesIn((await repo.openings())[0]!)]).toEqual([0, 1]);
  });
  it('corrigir muda só os termos', async () => {
    const o = await start('s');
    await repo.changeOpening(o.id, [card('x:101', 1)]);
    await repo.editOpening(o.id, { ...terms, pricePaid: 80 });
    expect((await repo.openings())[0]).toMatchObject({ pricePaid: 80, quantity: 1, cards: [{ printingId: 'x:101' }] });
  });
  it('excluir devolve o selado e tira as cartas só se pedido', async () => {
    const a = await start('s'), b = await start('s');
    await repo.changeOpening(a.id, [card('x:101', 1)]);
    await repo.changeOpening(b.id, [card('x:102', 1)]);
    await repo.removeOpening(a.id, { cards: false, sealed: false });
    expect([await total('x:101'), await db.sealed.count()]).toEqual([1, 0]);
    expect(await repo.removeOpening(b.id, { cards: true, sealed: true })).toBe(0);
    expect([await total('x:102'), (await db.sealed.get('s'))!.quantity, await db.openings.count()]).toEqual([0, 1, 0]);
  });

  const lots = async () => (await repo.all()).map((i) => [i.snapshot.code, i.quantity, i.pricePaid, i.condition]).sort();
  const get = async (id: string) => (await repo.openings()).find((o) => o.id === id)!;
  describe('divisão do preço', () => {
    it('cada carta recebe a parte dela, e o que já havia na coleção não muda', async () => {
      const o = await start('s');
      await repo.quickAdd(entry('x:101'), 5);
      await repo.changeOpening(o.id, [card('x:101', 2, null, 1), card('x:102', 1, null, 8), card('x:104', 1, null, null)]);
      expect(await repo.splitOpening(o.id)).toBe(0);
      expect(await lots()).toEqual([['OP91-001', 1, 80, 'NM'], ['OP91-001', 2, 10, 'NM'], ['OP91-001', 5, null, 'NM'], ['OP91-003', 1, null, 'NM']]);
      expect([splitState(await get(o.id)), (await repo.all()).find((i) => i.pricePaid === 80)!.acquiredAt]).toEqual(['done', '2099-03-02']);
      const s = await repo.sell('card', (await repo.all()).find((i) => i.pricePaid === 80)!.id, 1, { price: 100, currency: 'BRL', fees: 0, date: '2099-04-01', note: '' }, 5);
      expect(s.lot.pricePaid).toBe(80);
    });
    it('desfazer devolve a coleção como estava', async () => {
      const o = await start(null);
      await repo.quickAdd(entry('x:101'), 5);
      await repo.changeOpening(o.id, [card('x:101', 2), card('x:103', 1, 'foil')]);
      await repo.splitOpening(o.id);
      await repo.unsplitOpening(o.id);
      expect(await lots()).toEqual([['OP91-001', 7, null, 'NM'], ['OP91-002', 1, null, 'NM']]);
      expect([splitState(await get(o.id)), await db.items.count()]).toEqual(['none', 2]);
    });
    it('carta nova ou preço corrigido pedem para refazer, e refazer não duplica', async () => {
      const o = await start(null);
      await repo.changeOpening(o.id, [card('x:101', 1), card('x:102', 1)]);
      await repo.splitOpening(o.id);
      await repo.changeOpening(o.id, [card('x:101', 2)]);
      expect(splitState(await get(o.id))).toBe('stale');
      await repo.splitOpening(o.id);
      expect(await lots()).toEqual([['OP91-001', 1, 25, 'NM'], ['OP91-001', 3, 25, 'NM']]);
      await repo.editOpening(o.id, { ...terms, pricePaid: 200 });
      expect(splitState(await get(o.id))).toBe('stale');
      await repo.splitOpening(o.id);
      expect([(await lots()).map((l) => l[2]), splitState(await get(o.id))]).toEqual([[50, 50], 'done']);
    });
    it('mantém detalhes e preço que a pessoa pôs, e avisa o que não achou', async () => {
      const o = await start(null);
      await repo.changeOpening(o.id, [card('x:101', 1), card('x:102', 1), card('x:103', 2)]);
      const at = async (id: string) => (await repo.all()).find((i) => i.printingId === id)!;
      await db.items.update((await at('x:101')).id, { condition: 'LP' });
      await db.items.update((await at('x:102')).id, { pricePaid: 7 });
      await repo.sell('card', (await at('x:103')).id, 1, { price: 1, currency: 'BRL', fees: 0, date: '2099-04-01', note: '' }, 5);
      expect(await repo.splitOpening(o.id)).toBe(2);
      expect(await lots()).toEqual([['OP91-001', 1, 25, 'LP'], ['OP91-001', 1, 7, 'NM'], ['OP91-002', 1, 25, 'NM']]);
      await db.items.update((await at('x:103')).id, { pricePaid: 3 });
      await repo.unsplitOpening(o.id);
      expect((await lots()).map((l) => [l[2], l[3]])).toEqual([[null, 'LP'], [7, 'NM'], [3, 'NM']]);
    });
    it('não põe custo em lote detalhado que é de antes da abertura', async () => {
      await repo.add(entry('x:101'), { condition: 'HP' });
      await db.items.toCollection().modify({ createdAt: '2000-01-01T00:00:00Z' });
      const o = await start(null);
      await repo.changeOpening(o.id, [card('x:101', 1)]);
      await repo.quickRemove('x:101');
      expect(await repo.splitOpening(o.id)).toBe(1);
      expect(await lots()).toEqual([['OP91-001', 1, null, 'HP']]);
    });
    it('carta com custo ainda sai da abertura e da coleção', async () => {
      const o = await start(null);
      await repo.changeOpening(o.id, [card('x:101', 2), card('x:102', 1)]);
      await repo.splitOpening(o.id);
      expect(await repo.changeOpening(o.id, [card('x:101', -1)])).toBe(0);
      expect([await total('x:101'), (await get(o.id)).cards[0]!.split!.quantity]).toEqual([1, 1]);
      expect(await repo.removeOpening(o.id, { cards: true, sealed: false })).toBe(0);
      expect(await db.items.count()).toBe(0);
    });
    it('devolver o selado tira o custo das cartas que ficam', async () => {
      const o = await start('s');
      await repo.changeOpening(o.id, [card('x:101', 1)]);
      await repo.splitOpening(o.id);
      await repo.removeOpening(o.id, { cards: false, sealed: true });
      expect([await lots(), (await db.sealed.get('s'))!.quantity]).toEqual([[['OP91-001', 1, null, 'NM']], 2]);
    });
    it('excluir só o registro mantém o custo nas cartas', async () => {
      const o = await start('s');
      await repo.changeOpening(o.id, [card('x:101', 1)]);
      await repo.splitOpening(o.id);
      await repo.removeOpening(o.id, { cards: false, sealed: false });
      expect(await lots()).toEqual([['OP91-001', 1, 100, 'NM']]);
    });
  });
});

describe('conta da divisão', () => {
  const o = (pricePaid: number | null, ...cards: OpenedCard[]) => opening({ pricePaid, cards });
  const sum = (x: Opening) => splitCost(x)!.reduce((n: number, v, i) => n + Math.round((v ?? 0) * 100) * x.cards[i]!.quantity, 0) / 100;
  it('é proporcional ao preço do dia, e carta sem preço fica sem parte', () => {
    expect(splitCost(o(100, pulled('x:101', 2, 1), pulled('x:102', 1, 8), pulled('x:104', 3, null)))).toEqual([10, 80, null]);
  });
  it('a soma bate com o que foi pago, mesmo com arredondamento', () => {
    const many = o(899.99, pulled('x:101', 137, 0.03), pulled('x:103', 91, 0.07), pulled('x:102', 1, 9.13), pulled('x:201', 1, 2));
    expect(sum(many)).toBe(899.99);
    expect(splitCost(many)!.every((v) => v !== null && v >= 0)).toBe(true);
  });
  it('conta todas as unidades abertas', () => expect(splitCost({ ...o(50, pulled('x:101', 1, 1)), quantity: 3 })).toEqual([150]));
  it('sem preço pago ou sem valor não há o que dividir', () => {
    expect([splitCost(o(null, pulled('x:101', 1, 1))), splitCost(o(100, pulled('x:104', 1, null))), splitCost(o(100))]).toEqual([null, null, null]);
    expect(splitCost(o(0, pulled('x:101', 1, 1)))).toEqual([0]);
  });
});

import { changeCopies, newDeck } from '../domain/deck';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogSource } from '../data/catalogSource';
import { CatalogDb, CollectionDb } from '../data/db';
import { CollectionRepo } from '../data/collectionRepo';
import { isStale, syncCatalog, syncHistory } from '../data/sync';
import { indexCatalog } from '../domain/catalogIndex';
import type { Manifest } from '../domain/types';
import Dexie from 'dexie';
import { newBinder, setSlot } from '../domain/binder';
import { sampleCatalog, sampleFx, sampleHistory, samplePrices } from './sample';

const e = (id: string) => indexCatalog(sampleCatalog).byId.get(id)!;
const manifest = (c: string, p: string): Manifest => ({
  schema: 1, source: { name: 't', url: '', sample: true }, sourceUpdatedAt: '', generatedAt: '',
  catalog: { file: 'c', hash: c }, prices: { file: 'p', hash: p }, counts: { sets: 2, cards: 5, printings: 8, priced: 4 },
});
const source = (m: Manifest) => ({ manifest: vi.fn(async () => m), catalog: vi.fn(async () => sampleCatalog), prices: vi.fn(async () => samplePrices), history: vi.fn(async () => sampleHistory) }) satisfies CatalogSource;

let n = 0, cat: CatalogDb, col: CollectionDb, repo: CollectionRepo;
beforeEach(() => { n++; cat = new CatalogDb(`cat${n}`); col = new CollectionDb(`col${n}`); repo = new CollectionRepo(col); });

describe('sincronização', () => {
  it('baixa só o que mudou', async () => {
    await syncCatalog(cat, source(manifest('a', 'a')));
    const s = source(manifest('a', 'b'));
    expect((await syncCatalog(cat, s)).changed).toBe(true);
    expect(s.catalog).not.toHaveBeenCalled();
    expect(s.prices).toHaveBeenCalledOnce();
  });
  it('mantém o catálogo anterior quando o download falha', async () => {
    await syncCatalog(cat, source(manifest('a', 'a')));
    const s = source(manifest('b', 'b'));
    s.catalog.mockRejectedValue(new Error('caiu'));
    await expect(syncCatalog(cat, s)).rejects.toThrow('caiu');
    expect((await cat.snapshots.get('current'))!.manifest.catalog.hash).toBe('a');
  });
  it('atualizar ou apagar o catálogo não toca na coleção', async () => {
    await repo.quickAdd(e('x:101'), 2);
    await syncCatalog(cat, source(manifest('a', 'a')));
    await syncCatalog(cat, source(manifest('b', 'b')));
    await cat.delete();
    expect((await repo.all()).map((i) => [i.printingId, i.quantity])).toEqual([['x:101', 2]]);
  });
});

describe('câmbio e histórico', () => {
  it('sem câmbio novo, mantém o último conhecido; câmbio absurdo é ignorado', async () => {
    await syncCatalog(cat, source({ ...manifest('a', 'a'), fx: sampleFx }));
    expect((await syncCatalog(cat, source(manifest('a', 'a')))).stored.manifest.fx).toEqual(sampleFx);
    expect((await syncCatalog(cat, source({ ...manifest('a', 'a'), fx: { ...sampleFx, usdBrl: 0 } }))).stored.manifest.fx).toEqual(sampleFx);
  });
  it('baixa o histórico só quando muda', async () => {
    const m = { ...manifest('a', 'a'), history: { file: 'h', hash: '1' } }, s = source(m);
    expect(await syncHistory(cat, s, manifest('a', 'a'))).toBe(false);
    expect(await syncHistory(cat, s, m)).toBe(true);
    expect(await syncHistory(cat, s, m)).toBe(false);
    expect(s.history).toHaveBeenCalledOnce();
    expect((await cat.history.get('current'))!.history).toEqual(sampleHistory);
  });
  it('catálogo guardado antes dos selados é trocado sem esperar', async () => {
    const { stored } = await syncCatalog(cat, source(manifest('a', 'a')));
    expect(isStale(stored)).toBe(false);
    expect(isStale({ ...stored, catalog: { ...stored.catalog, sealed: undefined } })).toBe(true);
  });
});

it('banco da Fase 1 é atualizado sem perder cartas', async () => {
  const old = new Dexie(`velho${n}`);
  old.version(1).stores({ items: 'id, printingId', settings: 'key' });
  await old.table('items').add({ id: 'a', printingId: 'x:101', quantity: 3, note: 'antiga' });
  old.close();
  const now = new CollectionDb(`velho${n}`);
  expect(await now.items.toArray()).toEqual([{ id: 'a', printingId: 'x:101', quantity: 3, note: 'antiga', valueBrl: null }]);
  expect(await now.wishlist.count()).toBe(0);
});

describe('dados da Fase 2', () => {
  const day = (date: string, usd: number) => ({ date, usd, brl: null, costBrl: null, costUsd: 0, copies: 1 });
  it('exportar e substituir devolve tudo igual', async () => {
    await repo.quickAdd(e('x:101'));
    await repo.saveBinder(newBinder('A', 3));
    await repo.saveDeck(newDeck('Deck', 'extra', {}, '2099-01-01T00:00:00Z', 'd1'));
    await repo.setManual('x:101', 9);
    await repo.saveDay(day('2099-01-01', 1));
    const all = await repo.exportAll();
    await repo.quickAdd(e('x:103'));
    await repo.setManual('x:103', 5);
    await repo.importData(all, 'replace');
    expect(await repo.exportAll()).toEqual(all);
  });
  it('toques seguidos num deck não se perdem', async () => {
    await repo.saveDeck(newDeck('Deck', 'extra', {}, '2099-01-01T00:00:00Z', 'd1'));
    await Promise.all([1, 1, 1, -1].map((by) => repo.editDeck('d1', (d) => changeCopies(d, { code: 'OP91-002', name: 'M' }, by))));
    expect((await repo.decks())[0]!.cards).toEqual([{ code: 'OP91-002', name: 'M', quantity: 2 }]);
  });
  it('backup antigo não apaga o que ele não conhece', async () => {
    await repo.saveBinder(newBinder('A', 3));
    await repo.importData({ items: [] }, 'replace');
    expect(await repo.binders()).toHaveLength(1);
  });
  it('um retrato por dia, em ordem de data', async () => {
    for (const [d, v] of [['2099-01-02', 2], ['2099-01-01', 1], ['2099-01-02', 3]] as const) await repo.saveDay(day(d, v));
    expect((await repo.days()).map((x) => x.usd)).toEqual([1, 3]);
  });
  it('edições seguidas na mesma pasta não se perdem', async () => {
    const b = newBinder('A', 3);
    await repo.saveBinder(b);
    await Promise.all([0, 1, 2].map((i) => repo.editBinder(b.id, (x) => setSlot(x, i, { printingId: `p${i}`, code: '', name: '' }))));
    expect((await repo.binders())[0]!.slots.filter(Boolean)).toHaveLength(3);
  });
});

describe('repositório da coleção', () => {
  it('toques rápidos simultâneos somam no mesmo lote', async () => {
    await Promise.all(Array.from({ length: 10 }, () => repo.quickAdd(e('x:101'))));
    const all = await repo.all();
    expect(all).toHaveLength(1);
    expect(all[0]!.quantity).toBe(10);
  });
  it('remover com um toque nunca mexe em lote com detalhes', async () => {
    await repo.add(e('x:101'), { note: 'presente' });
    await repo.quickAdd(e('x:101'));
    expect(await repo.quickRemove('x:101')).toBe(true);
    expect(await repo.quickRemove('x:101')).toBe(false);
    expect((await repo.all()).map((i) => i.note)).toEqual(['presente']);
  });
  it('lote em massa soma aos simples e cria lotes quando há detalhes', async () => {
    await repo.quickAdd(e('x:101'));
    await repo.addMany([{ entry: e('x:101'), quantity: 2 }], {});
    await repo.addMany([{ entry: e('x:101'), quantity: 1 }], { location: 'Caixa 1' });
    expect((await repo.all()).map((i) => i.quantity).sort()).toEqual([1, 3]);
  });
  it('mesclar atualiza por id sem duplicar; substituir troca tudo', async () => {
    await repo.quickAdd(e('x:101'), 2);
    const copy = await repo.all();
    await repo.quickAdd(e('x:103'));
    await repo.importData({ items: copy }, 'merge');
    expect(await repo.all()).toHaveLength(2);
    await repo.importData({ items: copy }, 'replace');
    expect(await repo.all()).toEqual(copy);
  });
  it('guarda ajustes e ignora valores inválidos', async () => {
    await Promise.all([repo.saveSettings({ usdBrl: 5.5 }), repo.saveSettings({ theme: 'dark' })]);
    expect(await repo.settings()).toMatchObject({ usdBrl: 5.5, theme: 'dark', keepCopies: 1 });
    await repo.saveSettings({ usdBrl: -1 });
    expect((await repo.settings()).usdBrl).toBeNull();
  });
});

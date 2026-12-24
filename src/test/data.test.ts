import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogSource } from '../data/catalogSource';
import { CatalogDb, CollectionDb } from '../data/db';
import { CollectionRepo } from '../data/collectionRepo';
import { syncCatalog } from '../data/sync';
import { indexCatalog } from '../domain/catalogIndex';
import type { Manifest } from '../domain/types';
import { sampleCatalog, samplePrices } from './sample';

const e = (id: string) => indexCatalog(sampleCatalog).byId.get(id)!;
const manifest = (c: string, p: string): Manifest => ({
  schema: 1, source: { name: 't', url: '', sample: true }, sourceUpdatedAt: '', generatedAt: '',
  catalog: { file: 'c', hash: c }, prices: { file: 'p', hash: p }, counts: { sets: 2, cards: 5, printings: 8, priced: 4 },
});
const source = (m: Manifest) => ({ manifest: vi.fn(async () => m), catalog: vi.fn(async () => sampleCatalog), prices: vi.fn(async () => samplePrices) }) satisfies CatalogSource;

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
    await repo.importItems(copy, 'merge');
    expect(await repo.all()).toHaveLength(2);
    await repo.importItems(copy, 'replace');
    expect(await repo.all()).toEqual(copy);
  });
  it('guarda ajustes e ignora valores inválidos', async () => {
    await Promise.all([repo.saveSettings({ usdBrl: 5.5 }), repo.saveSettings({ theme: 'dark' })]);
    expect(await repo.settings()).toMatchObject({ usdBrl: 5.5, theme: 'dark', keepCopies: 1 });
    await repo.saveSettings({ usdBrl: -1 });
    expect((await repo.settings()).usdBrl).toBeNull();
  });
});

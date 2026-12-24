import type { CatalogSource } from './catalogSource';
import type { CatalogDb, StoredCatalog } from './db';

const CHECK_EVERY = 6 * 60 * 60 * 1000;

/** Baixa só o que mudou e troca tudo numa gravação. Se algo falhar no caminho, o catálogo anterior continua valendo. */
export async function syncCatalog(db: CatalogDb, source: CatalogSource, now = new Date()): Promise<{ stored: StoredCatalog; changed: boolean }> {
  const old = await db.snapshots.get('current');
  const manifest = await source.manifest();
  const sameCatalog = old?.manifest.catalog.hash === manifest.catalog.hash;
  const samePrices = old?.manifest.prices.hash === manifest.prices.hash;
  const [catalog, prices] = await Promise.all([
    sameCatalog ? old.catalog : source.catalog(manifest),
    samePrices ? old.prices : source.prices(manifest),
  ]);
  const stored: StoredCatalog = { key: 'current', manifest, catalog, prices, checkedAt: now.toISOString() };
  await db.snapshots.put(stored);
  return { stored, changed: !sameCatalog || !samePrices };
}

export const isStale = (s: StoredCatalog, now = Date.now()) => now - Date.parse(s.checkedAt) > CHECK_EVERY;

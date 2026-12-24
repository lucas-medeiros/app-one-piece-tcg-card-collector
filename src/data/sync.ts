import type { CatalogSource } from './catalogSource';
import type { CatalogDb, StoredCatalog } from './db';
import type { Manifest } from '../domain/types';
import { isFx } from '../domain/validate';

const CHECK_EVERY = 6 * 60 * 60 * 1000;

/** Baixa só o que mudou e troca tudo numa gravação. Se algo falhar no caminho, o catálogo anterior continua valendo. */
export async function syncCatalog(db: CatalogDb, source: CatalogSource, now = new Date()): Promise<{ stored: StoredCatalog; changed: boolean }> {
  const old = await db.snapshots.get('current');
  const fresh = await source.manifest();
  // Se o câmbio do dia não veio, continua valendo o último conhecido, com a data dele à mostra.
  const fx = isFx(fresh.fx) ? fresh.fx : old?.manifest.fx;
  const manifest: Manifest = { ...fresh, fx };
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

/** Baixa o histórico de preços se ele mudou. Roda depois do catálogo, sem segurar a tela. */
export async function syncHistory(db: CatalogDb, source: CatalogSource, manifest: Manifest): Promise<boolean> {
  if (!manifest.history || (await db.history.get('current'))?.hash === manifest.history.hash) return false;
  await db.history.put({ key: 'current', hash: manifest.history.hash, history: await source.history(manifest) });
  return true;
}

/** Catálogo sem lista de selados é de antes da Fase 2 e precisa ser trocado logo. */
export const isStale = (s: StoredCatalog, now = Date.now()) => now - Date.parse(s.checkedAt) > CHECK_EVERY || !s.catalog.sealed;

import Dexie, { type EntityTable } from 'dexie';
import type { Catalog, CollectionItem, Manifest, PriceFile, Settings } from '../domain/types';

/** Dois bancos de propósito: atualizar ou apagar o catálogo não tem como tocar na coleção. */
export interface StoredCatalog { key: 'current'; manifest: Manifest; catalog: Catalog; prices: PriceFile; checkedAt: string }

export class CatalogDb extends Dexie {
  snapshots!: EntityTable<StoredCatalog, 'key'>;
  constructor(name = 'conves-catalogo') {
    super(name);
    this.version(1).stores({ snapshots: 'key' });
  }
}

export class CollectionDb extends Dexie {
  items!: EntityTable<CollectionItem, 'id'>;
  settings!: EntityTable<Settings & { key: 'user' }, 'key'>;
  constructor(name = 'conves-colecao') {
    super(name);
    this.version(1).stores({ items: 'id, printingId', settings: 'key' });
  }
}

export const catalogDb = new CatalogDb();
export const collectionDb = new CollectionDb();

import Dexie, { type EntityTable } from 'dexie';
import type { Binder, Catalog, CollectionItem, Deck, ManualPrice, Manifest, Match, PortfolioDay, PriceFile, PriceHistory, SealedItem, Settings, WishlistItem } from '../domain/types';

/** Dois bancos de propósito: atualizar ou apagar o catálogo não tem como tocar na coleção. */
export interface StoredCatalog { key: 'current'; manifest: Manifest; catalog: Catalog; prices: PriceFile; checkedAt: string }

/** Separado do catálogo para não pesar na abertura do app: só a tela de valor e a ficha da carta o leem. */
export interface StoredHistory { key: 'current'; hash: string; history: PriceHistory }

export class CatalogDb extends Dexie {
  snapshots!: EntityTable<StoredCatalog, 'key'>;
  history!: EntityTable<StoredHistory, 'key'>;
  constructor(name = 'conves-catalogo') {
    super(name);
    this.version(1).stores({ snapshots: 'key' });
    this.version(2).stores({ history: 'key' });
  }
}

export class CollectionDb extends Dexie {
  items!: EntityTable<CollectionItem, 'id'>;
  settings!: EntityTable<Settings & { key: 'user' }, 'key'>;
  sealed!: EntityTable<SealedItem, 'id'>;
  wishlist!: EntityTable<WishlistItem, 'printingId'>;
  binders!: EntityTable<Binder, 'id'>;
  manual!: EntityTable<ManualPrice, 'id'>;
  days!: EntityTable<PortfolioDay, 'date'>;
  decks!: EntityTable<Deck, 'id'>;
  matches!: EntityTable<Match, 'id'>;
  constructor(name = 'conves-colecao') {
    super(name);
    this.version(1).stores({ items: 'id, printingId', settings: 'key' });
    this.version(2).stores({ sealed: 'id, productId', wishlist: 'printingId', binders: 'id', manual: 'id', days: 'date' })
      .upgrade((tx) => tx.table('items').toCollection().modify((i: CollectionItem) => { i.valueBrl ??= null; }));
    this.version(3).stores({ decks: 'id' });
    this.version(4).stores({ matches: 'id' });
  }
}

export const catalogDb = new CatalogDb();
export const collectionDb = new CollectionDb();

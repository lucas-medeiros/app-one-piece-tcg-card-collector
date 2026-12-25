import Dexie, { type EntityTable, type Table } from 'dexie';
import type { CloudErrorKind } from './github';
import type { Binder, Catalog, CollectionItem, Deck, ManualPrice, Manifest, Match, Opening, PortfolioDay, PriceFile, PriceHistory, Sale, SealedItem, Settings, UserData, WishlistItem } from '../domain/types';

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

/** Ligação com a nuvem. Fica fora do backup e da tabela de ajustes porque tem o token. */
export interface CloudLink { key: 'link'; repo: string; token: string; lastSyncAt: string | null; error: { kind: CloudErrorKind; message: string } | null }
/** Último estado em comum com a nuvem e a versão do arquivo em que ele está. */
export interface CloudBase { key: 'base'; sha: string; data: UserData }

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
  sales!: EntityTable<Sale, 'id'>;
  openings!: EntityTable<Opening, 'id'>;
  cloud!: Table<CloudLink | CloudBase, 'link' | 'base'>;
  constructor(name = 'conves-colecao') {
    super(name);
    this.version(1).stores({ items: 'id, printingId', settings: 'key' });
    this.version(2).stores({ sealed: 'id, productId', wishlist: 'printingId', binders: 'id', manual: 'id', days: 'date' })
      .upgrade((tx) => tx.table('items').toCollection().modify((i: CollectionItem) => { i.valueBrl ??= null; }));
    this.version(3).stores({ decks: 'id' });
    this.version(4).stores({ matches: 'id' });
    this.version(5).stores({ cloud: 'key' });
    this.version(6).stores({ sales: 'id' });
    this.version(7).stores({ openings: 'id' });
  }
}

export const catalogDb = new CatalogDb();
export const collectionDb = new CollectionDb();

import type { Table } from 'dexie';
import type { CollectionDb } from './db';
import { DEFAULT_SETTINGS, type Binder, type Deck, type PortfolioDay, type SealedItem, type Settings, type UserData, type WishlistItem } from '../domain/types';
import type { Entry } from '../domain/catalogIndex';
import { isPlain, newItem, type ItemDetails } from '../domain/collection';
import { parseSettings } from '../domain/validate';

export class CollectionRepo {
  constructor(private db: CollectionDb) {}

  all = () => this.db.items.toArray();

  /** Soma ao lote simples da impressão, criando-o se preciso. Transação: toques rápidos não se atropelam. */
  quickAdd = (e: Entry, quantity = 1) =>
    this.db.transaction('rw', this.db.items, async () => {
      const lot = (await this.db.items.where('printingId').equals(e.printing.id).toArray()).find(isPlain);
      if (lot) await this.db.items.update(lot.id, { quantity: lot.quantity + quantity, updatedAt: new Date().toISOString() });
      else await this.db.items.add(newItem(e, { quantity }));
    });

  /** Tira uma cópia do lote simples. Lotes com detalhes nunca são mexidos por toque rápido: devolve false. */
  quickRemove = (printingId: string) =>
    this.db.transaction('rw', this.db.items, async () => {
      const lot = (await this.db.items.where('printingId').equals(printingId).toArray()).find(isPlain);
      if (!lot) return false;
      if (lot.quantity > 1) await this.db.items.update(lot.id, { quantity: lot.quantity - 1, updatedAt: new Date().toISOString() });
      else await this.db.items.delete(lot.id);
      return true;
    });

  add = (e: Entry, details: Partial<ItemDetails>) => this.db.items.add(newItem(e, details));
  update = (id: string, details: ItemDetails) => this.db.items.update(id, { ...details, updatedAt: new Date().toISOString() });
  remove = (id: string) => this.db.items.delete(id);

  addMany = (rows: { entry: Entry; quantity: number }[], details: Partial<ItemDetails>) =>
    this.db.transaction('rw', this.db.items, async () => {
      for (const r of rows) {
        const item = newItem(r.entry, { ...details, quantity: r.quantity });
        if (isPlain(item)) await this.quickAdd(r.entry, r.quantity);
        else await this.db.items.add(item);
      }
    });

  sealed = () => this.db.sealed.toArray();
  saveSealed = (i: SealedItem) => this.db.sealed.put({ ...i, updatedAt: new Date().toISOString() });
  removeSealed = (id: string) => this.db.sealed.delete(id);

  wishlist = () => this.db.wishlist.toArray();
  saveWish = (w: WishlistItem) => this.db.wishlist.put(w);
  removeWish = (printingId: string) => this.db.wishlist.delete(printingId);

  binders = () => this.db.binders.toArray();
  saveBinder = (b: Binder) => this.db.binders.put({ ...b, updatedAt: new Date().toISOString() });
  /** Lê e grava na mesma transação: toques seguidos numa pasta não se perdem. */
  editBinder = (id: string, change: (b: Binder) => Binder) =>
    this.db.transaction('rw', this.db.binders, async () => {
      const b = await this.db.binders.get(id);
      if (b) await this.saveBinder(change(b));
    });
  removeBinder = (id: string) => this.db.binders.delete(id);

  decks = () => this.db.decks.toArray();
  saveDeck = (d: Deck) => this.db.decks.put({ ...d, updatedAt: new Date().toISOString() });
  editDeck = (id: string, change: (d: Deck) => Deck) =>
    this.db.transaction('rw', this.db.decks, async () => {
      const d = await this.db.decks.get(id);
      if (d) await this.saveDeck(change(d));
    });
  removeDeck = (id: string) => this.db.decks.delete(id);

  manual = () => this.db.manual.toArray();
  /** null volta ao preço de mercado. */
  setManual = (id: string, brl: number | null) =>
    brl === null ? this.db.manual.delete(id) : this.db.manual.put({ id, brl, updatedAt: new Date().toISOString() });

  days = () => this.db.days.orderBy('date').toArray();
  /** Um retrato por dia: o último do dia fica. */
  saveDay = (d: PortfolioDay) => this.db.days.put(d);

  exportAll = async (): Promise<UserData> => {
    const [items, sealed, wishlist, binders, decks, manual, days] = await Promise.all([this.all(), this.sealed(), this.wishlist(), this.binders(), this.decks(), this.manual(), this.days()]);
    return { items, sealed, wishlist, binders, decks, manual, days };
  };

  /** merge: atualiza registros de mesmo id e acrescenta os novos. replace: troca as listas que vieram. O que não veio fica como está. Tudo ou nada. */
  importData = (data: Partial<UserData>, mode: 'merge' | 'replace') => {
    const { items, sealed, wishlist, binders, decks, manual, days } = this.db;
    return this.db.transaction('rw', [items, sealed, wishlist, binders, decks, manual, days], async () => {
      const put = async <T>(table: Table<T, string>, rows: T[] | undefined) => {
        if (!rows) return;
        if (mode === 'replace') await table.clear();
        await table.bulkPut(rows);
      };
      await put(items, data.items);
      await put(sealed, data.sealed);
      await put(wishlist, data.wishlist);
      await put(binders, data.binders);
      await put(decks, data.decks);
      await put(manual, data.manual);
      await put(days, data.days);
    });
  };

  settings = async (): Promise<Settings> => parseSettings((await this.db.settings.get('user')) ?? DEFAULT_SETTINGS);
  saveSettings = (patch: Partial<Settings>) =>
    this.db.transaction('rw', this.db.settings, async () => {
      await this.db.settings.put({ ...(await this.settings()), ...patch, key: 'user' });
    });
}

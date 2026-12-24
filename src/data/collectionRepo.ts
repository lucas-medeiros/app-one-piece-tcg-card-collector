import type { CollectionDb } from './db';
import { DEFAULT_SETTINGS, type CollectionItem, type Settings } from '../domain/types';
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

  /** merge: atualiza lotes de mesmo id e acrescenta os novos. replace: troca a coleção inteira. Tudo ou nada. */
  importItems = (items: CollectionItem[], mode: 'merge' | 'replace') =>
    this.db.transaction('rw', this.db.items, async () => {
      if (mode === 'replace') await this.db.items.clear();
      await this.db.items.bulkPut(items);
    });

  settings = async (): Promise<Settings> => parseSettings((await this.db.settings.get('user')) ?? DEFAULT_SETTINGS);
  saveSettings = (patch: Partial<Settings>) =>
    this.db.transaction('rw', this.db.settings, async () => {
      await this.db.settings.put({ ...(await this.settings()), ...patch, key: 'user' });
    });
}

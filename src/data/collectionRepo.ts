import type { Table } from 'dexie';
import type { CloudBase, CloudLink, CollectionDb } from './db';
import { DEFAULT_SETTINGS, type Binder, type CollectionItem, type Deck, type Match, type OpenedCard, type Opening, type OpeningTerms, type PortfolioDay, type Sale, type SaleTerms, type SealedItem, type Settings, type UserData, type WishlistItem } from '../domain/types';
import type { Entry } from '../domain/catalogIndex';
import { isPlain, newItem, type ItemDetails } from '../domain/collection';
import { changeCards, splitCost, withoutSplit, type PulledCard } from '../domain/openings';
import { NO_DATA, normalize, rowsById, same, TABLES } from '../domain/merge';
import { parseSettings } from '../domain/validate';

type OpenedFinish = CollectionItem['finish'];
export interface TradeChange { take: { lotId: string; quantity: number }[]; add: { entry: Entry; details: Partial<ItemDetails> }[]; unwish: string[] }
/** Estado das cartas envolvidas antes e depois da troca. Só vale para desfazer enquanto nada mais mexeu nelas. */
export interface TradeUndo { ids: string[]; before: CollectionItem[]; after: CollectionItem[]; wishes: WishlistItem[] }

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

  private lotsOf = async (ids: string[]) => (await this.db.items.where('printingId').anyOf(ids).toArray()).sort((a, b) => a.id.localeCompare(b.id));

  /** Tira o que foi dado e inclui o que foi recebido, tudo ou nada. */
  applyTrade = ({ take, add, unwish }: TradeChange): Promise<TradeUndo> =>
    this.db.transaction('rw', this.db.items, this.db.wishlist, async () => {
      const leaving = await this.db.items.bulkGet(take.map((t) => t.lotId));
      const ids = [...new Set([...leaving.flatMap((i) => (i ? [i.printingId] : [])), ...add.map((a) => a.entry.printing.id)])];
      const before = await this.lotsOf(ids);
      const wishes = (await this.db.wishlist.bulkGet(unwish)).filter((w) => w !== undefined);
      for (const [n, t] of take.entries()) {
        const lot = leaving[n];
        if (!lot || lot.quantity < t.quantity) throw new Error('A coleção mudou enquanto a troca era conferida.');
        if (lot.quantity === t.quantity) await this.db.items.delete(lot.id);
        else await this.db.items.update(lot.id, { quantity: lot.quantity - t.quantity, updatedAt: new Date().toISOString() });
      }
      for (const a of add) await this.addMany([{ entry: a.entry, quantity: a.details.quantity ?? 1 }], a.details);
      await this.db.wishlist.bulkDelete(unwish);
      return { ids, before, after: await this.lotsOf(ids), wishes };
    });

  /** false se as cartas da troca já mudaram de novo: desfazer apagaria essa mudança. */
  undoTrade = (u: TradeUndo) =>
    this.db.transaction('rw', this.db.items, this.db.wishlist, async () => {
      if (JSON.stringify(await this.lotsOf(u.ids)) !== JSON.stringify(u.after)) return false;
      await this.db.items.where('printingId').anyOf(u.ids).delete();
      await this.db.items.bulkAdd(u.before);
      await this.db.wishlist.bulkPut(u.wishes);
      return true;
    });

  sealed = () => this.db.sealed.toArray();
  saveSealed = (i: SealedItem) => this.db.sealed.put({ ...i, updatedAt: new Date().toISOString() });
  removeSealed = (id: string) => this.db.sealed.delete(id);

  wishlist = () => this.db.wishlist.toArray();
  saveWish = (w: WishlistItem) => this.db.wishlist.put({ ...w, updatedAt: new Date().toISOString() });
  /** Acrescenta de uma vez, sem mexer no que já estava na lista. */
  addWishes = (list: WishlistItem[]) =>
    this.db.transaction('rw', this.db.wishlist, async () => {
      const there = new Set(await this.db.wishlist.toCollection().primaryKeys()), now = new Date().toISOString();
      await this.db.wishlist.bulkPut(list.filter((w) => !there.has(w.printingId)).map((w) => ({ ...w, updatedAt: now })));
    });
  removeWishes = (ids: string[]) => this.db.wishlist.bulkDelete(ids);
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
  /** As partidas do deck continuam no registro. */
  removeDeck = (id: string) => this.db.decks.delete(id);

  matches = () => this.db.matches.toArray();
  saveMatch = (m: Match) => this.db.matches.put({ ...m, updatedAt: new Date().toISOString() });
  removeMatch = (id: string) => this.db.matches.delete(id);

  sales = () => this.db.sales.toArray();
  /** Tira as cópias do lote e registra a venda, tudo ou nada. */
  sell = (kind: Sale['kind'], lotId: string, quantity: number, terms: SaleTerms, usdBrl: number | null): Promise<Sale> =>
    this.db.transaction('rw', this.db.items, this.db.sealed, this.db.sales, async () => {
      const table = (kind === 'card' ? this.db.items : this.db.sealed) as unknown as Table<Sale['lot'], string>;
      const lot = await table.get(lotId), now = new Date().toISOString();
      if (!lot || quantity < 1 || lot.quantity < quantity) throw new Error('Você não tem essa quantidade neste lote.');
      if (lot.quantity === quantity) await table.delete(lotId);
      else await table.put({ ...lot, quantity: lot.quantity - quantity, updatedAt: now });
      const sale = { ...terms, id: crypto.randomUUID(), kind, lot: { ...lot, quantity }, usdBrl, createdAt: now, updatedAt: now } as Sale;
      await this.db.sales.add(sale);
      return sale;
    });
  editSale = (id: string, terms: SaleTerms) =>
    this.db.transaction('rw', this.db.sales, async () => {
      const s = await this.db.sales.get(id);
      if (s) await this.db.sales.put({ ...s, ...terms, updatedAt: new Date().toISOString() });
    });
  /** Devolve cópias que tinham saído. Se o lote ainda existe igual, soma nele; se mudou, voltam como lote à parte. */
  private giveBack = async (table: Table<Sale['lot'], string>, lot: Sale['lot']) => {
    const old = await table.get(lot.id), now = new Date().toISOString();
    const bare = (l: Sale['lot']) => JSON.stringify(Object.entries({ ...l, quantity: 0, updatedAt: '' }).sort(([a], [b]) => a.localeCompare(b)));
    if (!old) await table.add({ ...lot, updatedAt: now });
    else if (bare(old) === bare(lot)) await table.put({ ...old, quantity: old.quantity + lot.quantity, updatedAt: now });
    else await table.add({ ...lot, id: crypto.randomUUID(), updatedAt: now });
  };
  /** Devolve as cópias à coleção e apaga a venda. */
  undoSale = (id: string) =>
    this.db.transaction('rw', this.db.items, this.db.sealed, this.db.sales, async () => {
      const s = await this.db.sales.get(id);
      if (!s) return;
      await this.giveBack((s.kind === 'card' ? this.db.items : this.db.sealed) as unknown as Table<Sale['lot'], string>, s.lot);
      await this.db.sales.delete(id);
    });

  openings = () => this.db.openings.toArray();
  /** Registra a abertura e, se o produto estava nos selados, tira as unidades de lá. */
  openSealed = (product: Pick<Opening, 'productId' | 'snapshot' | 'quantity' | 'collect'>, terms: OpeningTerms, usdBrl: number | null, lotId: string | null): Promise<Opening> =>
    this.db.transaction('rw', this.db.sealed, this.db.openings, async () => {
      const lot = lotId === null ? null : await this.db.sealed.get(lotId), now = new Date().toISOString(), { quantity } = product;
      if (lotId !== null) {
        if (!lot || lot.quantity < quantity) throw new Error('Você não tem essa quantidade neste lote.');
        if (lot.quantity === quantity) await this.db.sealed.delete(lotId);
        else await this.db.sealed.put({ ...lot, quantity: lot.quantity - quantity, updatedAt: now });
      }
      const o: Opening = { ...product, ...terms, id: crypto.randomUUID(), usdBrl, sealed: lot ? { ...lot, quantity } : null, cards: [], createdAt: now, updatedAt: now };
      await this.db.openings.add(o);
      return o;
    });
  editOpening = (id: string, terms: OpeningTerms) =>
    this.db.transaction('rw', this.db.openings, async () => {
      const o = await this.db.openings.get(id);
      if (o) await this.db.openings.put({ ...o, ...terms, updatedAt: new Date().toISOString() });
    });
  /** Tira da coleção cópias que a abertura pôs: primeiro dos lotes sem detalhes, depois dos que só têm a parte dela no preço. Devolve quantas não achou. */
  private takePulled = async (o: Opening, c: OpenedCard, quantity: number) => {
    const plain = (i: CollectionItem) => i.finish === c.finish && isPlain({ ...i, finish: null });
    const lots = await this.db.items.where('printingId').equals(c.printingId).toArray();
    let left = quantity;
    for (const i of [...lots.filter(plain), ...lots.filter((i) => !plain(i) && plain(withoutSplit(i, c.split, o)))]) {
      if (!left) break;
      const n = Math.min(left, i.quantity);
      if (n === i.quantity) await this.db.items.delete(i.id);
      else await this.db.items.update(i.id, { quantity: i.quantity - n, updatedAt: new Date().toISOString() });
      left -= n;
    }
    return left;
  };
  /**
   * Soma ou tira cartas de uma abertura e, se ela alimenta a coleção, faz o mesmo lá.
   * Devolve quantas cópias tiradas continuam na coleção, por terem ganhado detalhes ou já terem saído.
   */
  changeOpening = (id: string, rows: (PulledCard & { usd: number | null })[]): Promise<number> =>
    this.db.transaction('rw', this.db.openings, this.db.items, async () => {
      const o = await this.db.openings.get(id), stayed = new Map<string, number>();
      if (!o) return 0;
      let cards = o.cards;
      for (const { usd, ...r } of rows) {
        const key = r.entry.printing.id, old = cards.find((c) => c.printingId === key && c.finish === r.finish);
        cards = changeCards(cards, r, usd);
        if (!o.collect) continue;
        if (r.quantity < 0) { if (old) stayed.set(key, (stayed.get(key) ?? 0) + await this.takePulled(o, old, Math.min(old.quantity, -r.quantity))); continue; }
        // Troca de acabamento: a cópia que não pôde sair já está na coleção, e somá-la de novo a duplicaria.
        const extra = Math.min(stayed.get(key) ?? 0, r.quantity), n = r.quantity - extra;
        stayed.set(key, (stayed.get(key) ?? 0) - extra);
        if (n) await this.addPulled(r.entry, r.finish, n);
      }
      await this.db.openings.put({ ...o, cards, updatedAt: new Date().toISOString() });
      return [...stayed.values()].reduce((a, b) => a + b, 0);
    });
  private addPulled = async (e: Entry, finish: OpenedFinish, quantity: number) => {
    if (finish === null) return this.quickAdd(e, quantity);
    const lot = (await this.db.items.where('printingId').equals(e.printing.id).toArray()).find((i) => i.finish === finish && isPlain({ ...i, finish: null }));
    if (lot) await this.db.items.update(lot.id, { quantity: lot.quantity + quantity, updatedAt: new Date().toISOString() });
    else await this.db.items.add(newItem(e, { finish, quantity }));
  };
  /** Tira das cartas a parte que receberam. Lote que volta a ser simples se junta ao que já existe. */
  private clearSplit = async (o: Opening) => {
    for (const c of o.cards) for (const id of c.split?.lots ?? []) {
      const lot = await this.db.items.get(id), bare = lot && withoutSplit(lot, c.split, o);
      if (!lot || bare === lot) continue;
      const simple = (i: CollectionItem) => i.finish === c.finish && isPlain({ ...i, finish: null });
      const twin = simple(bare!) ? (await this.db.items.where('printingId').equals(c.printingId).toArray()).find((i) => i.id !== id && simple(i)) : undefined, now = new Date().toISOString();
      if (twin) { await this.db.items.update(twin.id, { quantity: twin.quantity + lot.quantity, updatedAt: now }); await this.db.items.delete(id); }
      else await this.db.items.put({ ...bare!, updatedAt: now });
    }
  };
  /**
   * Divide o preço pago entre as cartas da coleção, refazendo uma divisão anterior.
   * Procura as cópias em lotes sem preço pago: os simples e os que ganharam detalhes depois da abertura. Devolve quantas não achou, por já terem saído ou terem preço próprio.
   */
  splitOpening = (id: string): Promise<number> =>
    this.db.transaction('rw', this.db.openings, this.db.items, async () => {
      const o = await this.db.openings.get(id), plan = o && splitCost(o);
      if (!o || !o.collect || !plan) return 0;
      await this.clearSplit(o);
      let missing = 0;
      const now = new Date().toISOString(), cards: OpenedCard[] = [];
      for (const [n, c] of o.cards.entries()) {
        const paid = plan[n] ?? null;
        if (paid === null) { cards.push({ ...c, split: null }); continue; }
        const plain = (i: CollectionItem) => isPlain({ ...i, finish: null });
        const lots = (await this.db.items.where('printingId').equals(c.printingId).toArray())
          .filter((i) => i.finish === c.finish && i.language === 'EN' && i.pricePaid === null && (plain(i) || i.createdAt >= o.createdAt)).sort((a, b) => Number(plain(b)) - Number(plain(a)));
        const cost = { pricePaid: paid, currency: o.currency, updatedAt: now }, got: string[] = [];
        let left = c.quantity;
        for (const i of lots) {
          if (!left) break;
          const q = Math.min(left, i.quantity), whole = q === i.quantity, part = { ...i, ...cost, acquiredAt: i.acquiredAt ?? o.date, id: whole ? i.id : crypto.randomUUID(), quantity: q };
          if (!whole) await this.db.items.update(i.id, { quantity: i.quantity - q, updatedAt: now });
          await this.db.items.put(part);
          got.push(part.id);
          left -= q;
        }
        missing += left;
        cards.push({ ...c, split: { paid, quantity: c.quantity, lots: got } });
      }
      await this.db.openings.put({ ...o, cards, updatedAt: now });
      return missing;
    });
  unsplitOpening = (id: string) =>
    this.db.transaction('rw', this.db.openings, this.db.items, async () => {
      const o = await this.db.openings.get(id);
      if (!o) return;
      await this.clearSplit(o);
      await this.db.openings.put({ ...o, cards: o.cards.map((c) => ({ ...c, split: null })), updatedAt: new Date().toISOString() });
    });
  /** Exclui o registro. As cartas e o produto só voltam ao que eram se `undo` pedir. Devolve quantas cópias não puderam sair da coleção. */
  removeOpening = (id: string, undo: { cards: boolean; sealed: boolean }): Promise<number> =>
    this.db.transaction('rw', this.db.openings, this.db.items, this.db.sealed, async () => {
      const o = await this.db.openings.get(id);
      if (!o) return 0;
      let left = 0;
      if (undo.cards && o.collect) for (const c of o.cards) left += await this.takePulled(o, c, c.quantity);
      if (undo.sealed && o.sealed) {
        // O custo volta com o produto: deixá-lo também nas cartas contaria duas vezes.
        await this.clearSplit(o);
        await this.giveBack(this.db.sealed as unknown as Table<Sale['lot'], string>, o.sealed);
      }
      await this.db.openings.delete(id);
      return left;
    });

  manual = () => this.db.manual.toArray();
  /** null volta ao preço de mercado. */
  setManual = (id: string, brl: number | null) =>
    brl === null ? this.db.manual.delete(id) : this.db.manual.put({ id, brl, updatedAt: new Date().toISOString() });

  days = () => this.db.days.orderBy('date').toArray();
  /** Um retrato por dia: o último do dia fica. */
  saveDay = (d: PortfolioDay) => this.db.days.put(d);

  exportAll = async (): Promise<UserData> => {
    const [items, sealed, wishlist, binders, decks, matches, sales, openings, manual, days] = await Promise.all([this.all(), this.sealed(), this.wishlist(), this.binders(), this.decks(), this.matches(), this.sales(), this.openings(), this.manual(), this.days()]);
    return { items, sealed, wishlist, binders, decks, matches, sales, openings, manual, days };
  };

  /** merge: atualiza registros de mesmo id e acrescenta os novos. replace: troca as listas que vieram. O que não veio fica como está. Tudo ou nada. */
  importData = (data: Partial<UserData>, mode: 'merge' | 'replace') => {
    const { items, sealed, wishlist, binders, decks, matches, sales, openings, manual, days } = this.db;
    return this.db.transaction('rw', [items, sealed, wishlist, binders, decks, matches, sales, openings, manual, days], async () => {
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
      await put(matches, data.matches);
      await put(sales, data.sales);
      await put(openings, data.openings);
      await put(manual, data.manual);
      await put(days, data.days);
    });
  };

  cloudLink = async () => ((await this.db.cloud.get('link')) as CloudLink | undefined) ?? null;
  /** Uma base gravada por uma versão anterior pode não ter todas as listas. */
  cloudBase = async (): Promise<CloudBase | null> => {
    const base = (await this.db.cloud.get('base')) as CloudBase | undefined;
    return base ? { ...base, data: { ...NO_DATA, ...base.data } } : null;
  };
  /** Mudar de repositório descarta a base: o estado em comum era com o outro. Trocar só o token a mantém. */
  connectCloud = (repo: string, token: string) =>
    this.db.transaction('rw', this.db.cloud, async () => {
      if ((await this.cloudLink())?.repo !== repo) await this.db.cloud.delete('base');
      await this.db.cloud.put({ key: 'link', repo, token, lastSyncAt: null, error: null });
    });
  noteCloud = (patch: Partial<Pick<CloudLink, 'lastSyncAt' | 'error'>>) =>
    this.db.transaction('rw', this.db.cloud, async () => { const l = await this.cloudLink(); if (l) await this.db.cloud.put({ ...l, ...patch }); });
  /** Apaga o token e a base deste aparelho. A coleção fica, aqui e na nuvem. */
  disconnectCloud = () => this.db.cloud.clear();

  /** Desfaz uma ligação que não deu certo. */
  restoreCloud = (link: CloudLink | null, base: CloudBase | null) =>
    this.db.transaction('rw', this.db.cloud, async () => {
      await this.db.cloud.clear();
      await this.db.cloud.bulkPut([link, base].filter((x) => x !== null));
    });

  /**
   * Grava o resultado da junção. `seen` é o que havia aqui quando ela foi feita: o que mudou depois disso não é tocado,
   * e, como difere da base nova, sobe na próxima rodada.
   */
  receive = (seen: UserData, merged: UserData, base: Omit<CloudBase, 'key'>) =>
    this.db.transaction('rw', [...TABLES.map((t) => this.db[t]), this.db.cloud], async () => {
      if (!(await this.cloudLink())) return; // desligada enquanto a rede respondia
      const now = normalize(await this.exportAll());
      for (const t of TABLES) {
        const table = this.db[t] as unknown as Table<object, string>;
        const [before, after, current] = [rowsById(t, seen), rowsById(t, merged), rowsById(t, now)];
        const free = (id: string) => !same(before.get(id), after.get(id)) && same(before.get(id), current.get(id));
        await table.bulkPut([...after].filter(([id]) => free(id)).map(([, row]) => row));
        await table.bulkDelete([...before.keys()].filter((id) => !after.has(id) && free(id)));
      }
      await this.db.cloud.put({ key: 'base', ...base });
    });

  settings = async (): Promise<Settings> => parseSettings((await this.db.settings.get('user')) ?? DEFAULT_SETTINGS);
  saveSettings = (patch: Partial<Settings>) =>
    this.db.transaction('rw', this.db.settings, async () => {
      await this.db.settings.put({ ...(await this.settings()), ...patch, key: 'user' });
    });
}

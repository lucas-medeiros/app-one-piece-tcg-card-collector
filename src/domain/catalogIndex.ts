import type { Card, CardSet, Catalog, Printing } from './types';
import { fold, foldCode } from './text';

export interface Entry {
  printing: Printing;
  card: Card;
  set: CardSet;
  /** Texto dobrado para busca por nome e variante. */
  haystack: string;
  codeKey: string;
}

export interface CatalogIndex {
  catalog: Catalog;
  /** Do mais novo ao mais antigo, com os ainda não lançados no fim. */
  sets: CardSet[];
  upcoming: ReadonlySet<string>;
  setById: Map<string, CardSet>;
  entries: Entry[];
  byId: Map<string, Entry>;
  byCode: Map<string, Entry[]>;
  bySet: Map<string, Entry[]>;
}

const KIND_ORDER = { base: 0, reprint: 1, promo: 2, foil: 3, parallel: 4, sp: 5, treasure: 6, manga: 7, serial: 8 } as const;

export function indexCatalog(catalog: Catalog, today = new Date().toISOString().slice(0, 10)): CatalogIndex {
  const upcoming = new Set(catalog.sets.filter((s) => s.releaseDate > today).map((s) => s.id));
  const bySetDate = (a: CardSet, b: CardSet) =>
    Number(upcoming.has(a.id)) - Number(upcoming.has(b.id)) || b.releaseDate.localeCompare(a.releaseDate) || a.id.localeCompare(b.id);
  const setById = new Map(catalog.sets.map((s) => [s.id, s]));
  const cards = new Map(catalog.cards.map((c) => [c.code, c]));
  const entries: Entry[] = [];
  for (const printing of catalog.printings) {
    const card = cards.get(printing.cardCode);
    const set = setById.get(printing.setId);
    if (!card || !set) continue;
    entries.push({ printing, card, set, haystack: ` ${fold(`${card.name} ${printing.label}`)}`, codeKey: foldCode(card.numbered ? card.code : '') });
  }
  // Ordem dos sets e, dentro deles, código impresso e depois variante.
  entries.sort(
    (a, b) =>
      bySetDate(a.set, b.set) ||
      Number(b.card.numbered) - Number(a.card.numbered) || ownFirst(a, b) || a.card.code.localeCompare(b.card.code) ||
      KIND_ORDER[a.printing.kind] - KIND_ORDER[b.printing.kind] || a.printing.id.localeCompare(b.printing.id),
  );
  const byCode = new Map<string, Entry[]>();
  const bySet = new Map<string, Entry[]>();
  for (const e of entries) {
    push(byCode, e.card.code, e);
    push(bySet, e.set.id, e);
  }
  return { catalog, sets: catalog.sets.toSorted(bySetDate), upcoming, setById, entries, byId: new Map(entries.map((e) => [e.printing.id, e])), byCode, bySet };
}

export const isOwnCode = (set: CardSet, code: string) =>
  set.ownPrefixes.length === 0 || set.ownPrefixes.includes(code.split('-')[0]!);

const ownFirst = (a: Entry, b: Entry) => Number(isOwnCode(b.set, b.card.code)) - Number(isOwnCode(a.set, a.card.code));

function push<K, V>(m: Map<K, V[]>, k: K, v: V) {
  const list = m.get(k);
  if (list) list.push(v);
  else m.set(k, [v]);
}

export function imageUrl(catalog: Catalog, p: Printing, size: keyof Catalog['images']): string | null {
  return p.imageId === null ? null : catalog.images[size].replace('{id}', p.imageId);
}

/** A impressão mais comum de um código: a normal do set de origem, quando existe. */
export function defaultPrinting(entries: Entry[]): Entry | undefined {
  const score = (e: Entry) =>
    KIND_ORDER[e.printing.kind] * 10 + (e.set.ownPrefixes.length && isOwnCode(e.set, e.card.code) ? 0 : e.set.kind === 'promo' ? 5 : 1);
  return entries.toSorted((a, b) => score(a) - score(b) || a.set.releaseDate.localeCompare(b.set.releaseDate))[0];
}

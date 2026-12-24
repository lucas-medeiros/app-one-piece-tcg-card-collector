import type { CardType, VariantKind } from './types';
import type { Entry } from './catalogIndex';
import { fold, foldCode } from './text';

export interface Filters {
  query: string;
  sets: string[];
  colors: string[];
  types: CardType[];
  rarities: string[];
  costs: number[];
  powers: number[];
  /** 0 representa "sem counter". */
  counters: number[];
  attributes: string[];
  traits: string[];
  keywords: string[];
  kinds: VariantKind[];
  owned: 'all' | 'have' | 'missing';
}

export const NO_FILTERS: Filters = {
  query: '', sets: [], colors: [], types: [], rarities: [], costs: [], powers: [], counters: [], attributes: [], traits: [], keywords: [], kinds: [], owned: 'all',
};

export const activeCount = (f: Filters) =>
  Object.entries(f).filter(([k, v]) => k !== 'query' && (Array.isArray(v) ? v.length > 0 : v !== 'all')).length;

const any = <T,>(wanted: T[], values: T[]) => wanted.length === 0 || values.some((v) => wanted.includes(v));

/** Dentro de um filtro as opções somam (OU); filtros diferentes se cruzam (E). Keywords exigem todas. */
export function applyFilters(entries: Entry[], f: Filters, owned: ReadonlySet<string>): Entry[] {
  const words = fold(f.query).split(' ').filter(Boolean);
  const code = foldCode(f.query);
  const looksLikeCode = /^(op|eb|st|prb)\d|^p\d{2,}|^\d{3}$/.test(code);
  return entries.filter((e) => {
    const { card: c, printing: p } = e;
    if (words.length) {
      const byCode = looksLikeCode && (/^\d{3}$/.test(code) ? e.codeKey.endsWith(code) : e.codeKey.startsWith(code));
      if (!byCode && !words.every((w) => e.haystack.includes(` ${w}`))) return false;
    }
    if (f.owned !== 'all' && owned.has(p.id) !== (f.owned === 'have')) return false;
    return any(f.sets, [e.set.id]) && any(f.colors, c.colors) && any(f.types, [c.type]) && any(f.rarities, [p.rarity]) &&
      (f.costs.length === 0 || (c.cost !== null && f.costs.includes(c.cost))) &&
      (f.powers.length === 0 || (c.power !== null && f.powers.includes(c.power))) &&
      (f.counters.length === 0 || (c.type === 'Character' && f.counters.includes(c.counter ?? 0))) &&
      any(f.attributes, c.attributes) && any(f.traits, c.traits) && any(f.kinds, [p.kind]) &&
      f.keywords.every((k) => c.keywords.includes(k));
  });
}

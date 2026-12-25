import type { Settings, UserData } from './types';
import { isObj, parseBinder, parseDay, parseDeckRecord, parseItem, parseManual, parseMatch, parseOpening, parseSale, parseSealed, parseSettings, parseWish } from './validate';

export interface Backup extends UserData { app: 'conves'; format: 7; exportedAt: string; settings: Settings }
/** O que um backup antigo não tem fica ausente, e a importação não mexe naquela parte. */
export interface ParsedBackup { exportedAt: string; settings: Settings; data: Partial<UserData> & Pick<UserData, 'items'> }

export const createBackup = (data: UserData, settings: Settings, now = new Date().toISOString()): Backup =>
  ({ app: 'conves', format: 7, exportedAt: now, settings, ...data });

/** Recusa o arquivo inteiro se algum item estiver corrompido: um backup restaurado pela metade perderia dados em silêncio. */
export function parseBackup(json: string): ParsedBackup {
  let v: unknown;
  try { v = JSON.parse(json); } catch { throw new Error('O arquivo não é um JSON válido.'); }
  if (!isObj(v) || v.app !== 'conves') throw new Error('Este arquivo não é um backup do Convés.');
  const format = v.format;
  if (format !== 1 && format !== 2 && format !== 3 && format !== 4 && format !== 5 && format !== 6 && format !== 7) throw new Error('Backup de uma versão mais nova do app. Atualize o Convés e tente de novo.');
  const file = v;
  function list<T>(key: keyof UserData, what: string, parse: (raw: unknown) => T | string, idOf: (x: T) => string): T[] {
    const raw = file[key];
    if (!Array.isArray(raw)) throw new Error(`Backup sem a lista de ${what}.`);
    const seen = new Set<string>();
    return raw.map((r: unknown, i) => {
      const x = parse(r);
      if (typeof x === 'string') throw new Error(`Item ${i + 1} da lista de ${what}: ${x}. Nada foi alterado.`);
      if (seen.has(idOf(x))) throw new Error(`Item ${i + 1} da lista de ${what} está repetido. Nada foi alterado.`);
      seen.add(idOf(x));
      return x;
    });
  }
  const items = list('items', 'cartas', parseItem, (x) => x.id);
  return {
    exportedAt: typeof v.exportedAt === 'string' ? v.exportedAt : '', settings: parseSettings(v.settings),
    data: format === 1 ? { items } : {
      items, sealed: list('sealed', 'selados', parseSealed, (x) => x.id), wishlist: list('wishlist', 'desejos', parseWish, (x) => x.printingId),
      binders: list('binders', 'pastas', parseBinder, (x) => x.id), manual: list('manual', 'preços informados', parseManual, (x) => x.id), days: list('days', 'retratos diários', parseDay, (x) => x.date),
      ...(format >= 3 && { decks: list('decks', 'decks', parseDeckRecord, (x) => x.id) }),
      ...(format >= 4 && { matches: list('matches', 'partidas', parseMatch, (x) => x.id) }),
      ...(format >= 5 && { sales: list('sales', 'vendas', parseSale, (x) => x.id) }),
      ...(format >= 6 && { openings: list('openings', 'aberturas', parseOpening, (x) => x.id) }),
    },
  };
}

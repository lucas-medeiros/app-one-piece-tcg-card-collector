import { CONDITIONS, CURRENCIES, DEFAULT_SETTINGS, GRADERS, LANGUAGES, type Catalog, type CollectionItem, type Manifest, type PriceFile, type Settings } from './types';

type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);
const str = (v: unknown) => (typeof v === 'string' ? v : '');

export function isIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(s);
}

export const isGrade = (n: number) => n >= 1 && n <= 10 && Number.isInteger(n * 2);
export const isQuantity = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 9999;

/** Valida um item vindo de arquivo. Devolve o motivo da recusa como texto. */
export function parseItem(v: unknown): CollectionItem | string {
  if (!isObj(v)) return 'não é um objeto';
  const s = v.snapshot;
  if (!str(v.id) || !str(v.printingId)) return 'sem identificador';
  if (!isObj(s) || !str(s.code) || !str(s.name)) return 'sem código ou nome da carta';
  if (!isQuantity(v.quantity)) return 'quantidade inválida';
  if (!oneOf(CONDITIONS, v.condition)) return 'condição inválida';
  if (!oneOf(LANGUAGES, v.language)) return 'idioma inválido';
  if (!oneOf(CURRENCIES, v.currency)) return 'moeda inválida';
  if (v.finish !== null && v.finish !== 'normal' && v.finish !== 'foil') return 'acabamento inválido';
  if (v.pricePaid !== null && !(typeof v.pricePaid === 'number' && v.pricePaid >= 0 && Number.isFinite(v.pricePaid))) return 'preço pago inválido';
  if (v.acquiredAt !== null && !isIsoDate(str(v.acquiredAt))) return 'data inválida';
  const g = v.grading;
  if (g !== null && !(isObj(g) && oneOf(GRADERS, g.company) && typeof g.grade === 'number' && isGrade(g.grade))) return 'graduação inválida';
  const now = new Date().toISOString();
  return {
    id: str(v.id), printingId: str(v.printingId),
    snapshot: { code: str(s.code), name: str(s.name), label: str(s.label), setCode: str(s.setCode) },
    quantity: v.quantity, language: v.language, finish: v.finish, condition: v.condition,
    grading: g as CollectionItem['grading'], pricePaid: v.pricePaid as number | null, currency: v.currency,
    acquiredAt: v.acquiredAt as string | null, location: str(v.location), note: str(v.note),
    createdAt: str(v.createdAt) || now, updatedAt: str(v.updatedAt) || now,
  };
}

export function parseSettings(v: unknown): Settings {
  const d = DEFAULT_SETTINGS;
  if (!isObj(v)) return d;
  return {
    theme: oneOf(['auto', 'light', 'dark'], v.theme) ? v.theme : d.theme,
    currency: oneOf(CURRENCIES, v.currency) ? v.currency : d.currency,
    usdBrl: typeof v.usdBrl === 'number' && v.usdBrl > 0 && Number.isFinite(v.usdBrl) ? v.usdBrl : null,
    keepCopies: Number.isInteger(v.keepCopies) && (v.keepCopies as number) >= 0 ? (v.keepCopies as number) : d.keepCopies,
    progressMode: oneOf(['basic', 'master'], v.progressMode) ? v.progressMode : d.progressMode,
    lastBackupAt: typeof v.lastBackupAt === 'string' ? v.lastBackupAt : null,
  };
}

export function assertManifest(v: unknown): asserts v is Manifest {
  if (!isObj(v) || v.schema !== 1 || !isObj(v.catalog) || !isObj(v.prices) || !str(v.catalog.hash) || !str(v.prices.hash) || !isObj(v.source)) {
    throw new Error('Índice do catálogo em formato desconhecido');
  }
}

export function assertCatalog(v: unknown): asserts v is Catalog {
  if (!isObj(v) || v.schema !== 1 || !isObj(v.images) || ![v.sets, v.cards, v.printings].every((l) => Array.isArray(l) && l.length > 0)) {
    throw new Error('Catálogo vazio ou em formato desconhecido');
  }
}

export function assertPrices(v: unknown): asserts v is PriceFile {
  if (!isObj(v) || v.schema !== 1 || !isObj(v.values)) throw new Error('Preços em formato desconhecido');
}

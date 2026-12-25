import {
  CONDITIONS, CURRENCIES, DEFAULT_SETTINGS, GRADERS, LANGUAGES, RESULTS,
  type Binder, type Catalog, type CollectionItem, type Deck, type FxRate, type ManualPrice, type CostSplit, type Manifest, type Match, type OpenedCard, type Opening, type PortfolioDay, type PriceFile, type PriceHistory, type Sale, type SealedItem, type Settings, type WishlistItem,
} from './types';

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

const amount = (v: unknown): v is number => typeof v === 'number' && v >= 0 && Number.isFinite(v);
const amountOrNull = (v: unknown): v is number | null => v === null || amount(v);
const dateOrNull = (v: unknown): v is string | null => v === null || isIsoDate(str(v));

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
  if (!amountOrNull(v.pricePaid)) return 'preço pago inválido';
  const valueBrl = v.valueBrl ?? null; // backups da Fase 1 não têm este campo
  if (!amountOrNull(valueBrl)) return 'valor atual inválido';
  if (!dateOrNull(v.acquiredAt)) return 'data inválida';
  const g = v.grading;
  if (g !== null && !(isObj(g) && oneOf(GRADERS, g.company) && typeof g.grade === 'number' && isGrade(g.grade))) return 'graduação inválida';
  const now = new Date().toISOString();
  return {
    id: str(v.id), printingId: str(v.printingId),
    snapshot: { code: str(s.code), name: str(s.name), label: str(s.label), setCode: str(s.setCode) },
    quantity: v.quantity, language: v.language, finish: v.finish, condition: v.condition,
    grading: g as CollectionItem['grading'], pricePaid: v.pricePaid, currency: v.currency,
    acquiredAt: v.acquiredAt, valueBrl, location: str(v.location), note: str(v.note),
    createdAt: str(v.createdAt) || now, updatedAt: str(v.updatedAt) || now,
  };
}

export function parseSealed(v: unknown): SealedItem | string {
  if (!isObj(v) || !str(v.id) || !str(v.productId)) return 'sem identificador';
  if (!isObj(v.snapshot) || !str(v.snapshot.name)) return 'sem nome do produto';
  if (!isQuantity(v.quantity)) return 'quantidade inválida';
  if (!amountOrNull(v.pricePaid) || !oneOf(CURRENCIES, v.currency)) return 'preço pago inválido';
  if (!dateOrNull(v.acquiredAt)) return 'data inválida';
  const now = new Date().toISOString();
  return {
    id: str(v.id), productId: str(v.productId), snapshot: { name: str(v.snapshot.name), setCode: str(v.snapshot.setCode) }, quantity: v.quantity, pricePaid: v.pricePaid,
    currency: v.currency, acquiredAt: v.acquiredAt, location: str(v.location), note: str(v.note), createdAt: str(v.createdAt) || now, updatedAt: str(v.updatedAt) || now,
  };
}

export function parseWish(v: unknown): WishlistItem | string {
  if (!isObj(v) || !str(v.printingId)) return 'sem identificador';
  const s = v.snapshot;
  if (!isObj(s) || !str(s.code) || !str(s.name)) return 'sem código ou nome da carta';
  if (v.priority !== 1 && v.priority !== 2 && v.priority !== 3) return 'prioridade inválida';
  if (!amountOrNull(v.targetPrice) || !oneOf(CURRENCIES, v.currency)) return 'preço-alvo inválido';
  return {
    printingId: str(v.printingId), snapshot: { code: str(s.code), name: str(s.name), label: str(s.label), setCode: str(s.setCode) },
    priority: v.priority, targetPrice: v.targetPrice, currency: v.currency, note: str(v.note), createdAt: str(v.createdAt) || new Date().toISOString(),
    ...(str(v.updatedAt) && { updatedAt: str(v.updatedAt) }),
  };
}

export function parseBinder(v: unknown): Binder | string {
  if (!isObj(v) || !str(v.id) || !str(v.name)) return 'sem identificador ou nome';
  if (v.cols !== 3 && v.cols !== 4) return 'formato de página inválido';
  if (!Array.isArray(v.slots) || !v.slots.length || v.slots.length % (v.cols * 3) !== 0) return 'número de bolsos inválido';
  const slots: Binder['slots'] = [];
  for (const s of v.slots as unknown[]) {
    if (s !== null && !(isObj(s) && str(s.printingId))) return 'bolso inválido';
    slots.push(s === null ? null : { printingId: str(s.printingId), code: str(s.code), name: str(s.name) });
  }
  const now = new Date().toISOString();
  return { id: str(v.id), name: str(v.name), cols: v.cols, slots, createdAt: str(v.createdAt) || now, updatedAt: str(v.updatedAt) || now };
}

export function parseDeckRecord(v: unknown): Deck | string {
  if (!isObj(v) || !str(v.id) || !str(v.name)) return 'sem identificador ou nome';
  if (!oneOf(['standard', 'extra'], v.format)) return 'formato de jogo inválido';
  if (v.leader !== null && !(isObj(v.leader) && str(v.leader.code))) return 'Leader inválido';
  if (!Array.isArray(v.cards)) return 'sem a lista de cartas';
  const cards = new Map<string, Deck['cards'][number]>();
  for (const c of v.cards as unknown[]) {
    if (!isObj(c) || !str(c.code) || !isQuantity(c.quantity) || cards.has(str(c.code))) return 'carta inválida ou repetida';
    cards.set(str(c.code), { code: str(c.code), name: str(c.name), quantity: c.quantity });
  }
  const now = new Date().toISOString();
  return {
    id: str(v.id), name: str(v.name), format: v.format, leader: isObj(v.leader) ? { code: str(v.leader.code), name: str(v.leader.name) } : null,
    cards: [...cards.values()], note: str(v.note), createdAt: str(v.createdAt) || now, updatedAt: str(v.updatedAt) || now,
  };
}

export function parseMatch(v: unknown): Match | string {
  if (!isObj(v) || !str(v.id) || !str(v.deckId) || !isObj(v.deck) || !str(v.deck.name)) return 'sem identificador ou deck';
  if (!oneOf(RESULTS, v.result)) return 'resultado inválido';
  if (v.first !== null && typeof v.first !== 'boolean') return 'ordem de início inválida';
  if (!isIsoDate(str(v.date))) return 'data inválida';
  const leader = (x: unknown) => (isObj(x) && str(x.code) ? { code: str(x.code), name: str(x.name) } : null);
  return { id: str(v.id), deckId: str(v.deckId), deck: { name: str(v.deck.name), leader: leader(v.deck.leader) }, opponent: leader(v.opponent), result: v.result, first: v.first, date: str(v.date), note: str(v.note), createdAt: str(v.createdAt) || new Date().toISOString(), ...(str(v.updatedAt) && { updatedAt: str(v.updatedAt) }) };
}

export function parseSale(v: unknown): Sale | string {
  if (!isObj(v) || !str(v.id)) return 'sem identificador';
  if (!amount(v.price) || !amount(v.fees) || !oneOf(CURRENCIES, v.currency)) return 'valor da venda inválido';
  if (!isIsoDate(str(v.date))) return 'data inválida';
  if (v.usdBrl !== null && !(amount(v.usdBrl) && v.usdBrl > 0)) return 'câmbio inválido';
  const now = new Date().toISOString();
  const sale = { id: str(v.id), price: v.price, currency: v.currency, fees: v.fees, date: str(v.date), note: str(v.note), usdBrl: v.usdBrl, createdAt: str(v.createdAt) || now, updatedAt: str(v.updatedAt) || now };
  if (v.kind === 'card') { const lot = parseItem(v.lot); return typeof lot === 'string' ? lot : { ...sale, kind: 'card', lot }; }
  if (v.kind === 'sealed') { const lot = parseSealed(v.lot); return typeof lot === 'string' ? lot : { ...sale, kind: 'sealed', lot }; }
  return 'tipo de venda inválido';
}

/** Ausente em backups anteriores à divisão do preço. */
function parseSplit(v: unknown): CostSplit | null | undefined {
  if (v === null || v === undefined) return null;
  return isObj(v) && amount(v.paid) && isQuantity(v.quantity) && Array.isArray(v.lots) && v.lots.every((x) => str(x)) ? { paid: v.paid, quantity: v.quantity, lots: v.lots as string[] } : undefined;
}

function parseOpenedCard(v: unknown): OpenedCard | null {
  if (!isObj(v) || !str(v.printingId) || !isObj(v.snapshot) || !str(v.snapshot.code) || !str(v.snapshot.name)) return null;
  if (!isQuantity(v.quantity) || !amountOrNull(v.usd) || (v.finish !== null && v.finish !== 'normal' && v.finish !== 'foil')) return null;
  const s = v.snapshot, split = parseSplit(v.split);
  if (split === undefined) return null;
  return { printingId: str(v.printingId), finish: v.finish, snapshot: { code: str(s.code), name: str(s.name), label: str(s.label), setCode: str(s.setCode) }, quantity: v.quantity, usd: v.usd, split };
}

export function parseOpening(v: unknown): Opening | string {
  if (!isObj(v) || !str(v.id) || !str(v.productId)) return 'sem identificador';
  if (!isObj(v.snapshot) || !str(v.snapshot.name)) return 'sem nome do produto';
  if (!isQuantity(v.quantity)) return 'quantidade inválida';
  if (!amountOrNull(v.pricePaid) || !oneOf(CURRENCIES, v.currency)) return 'preço pago inválido';
  if (!isIsoDate(str(v.date))) return 'data inválida';
  if (v.usdBrl !== null && !(amount(v.usdBrl) && v.usdBrl > 0)) return 'câmbio inválido';
  if (typeof v.collect !== 'boolean') return 'opção de coleção inválida';
  const sealed = v.sealed === null ? null : parseSealed(v.sealed);
  if (typeof sealed === 'string') return sealed;
  const cards = Array.isArray(v.cards) ? v.cards.map(parseOpenedCard) : [null];
  if (cards.includes(null)) return 'carta inválida';
  const now = new Date().toISOString();
  return {
    id: str(v.id), productId: str(v.productId), snapshot: { name: str(v.snapshot.name), setCode: str(v.snapshot.setCode) }, quantity: v.quantity, pricePaid: v.pricePaid, currency: v.currency,
    date: str(v.date), note: str(v.note), usdBrl: v.usdBrl, collect: v.collect, sealed, cards: cards as OpenedCard[], createdAt: str(v.createdAt) || now, updatedAt: str(v.updatedAt) || now,
  };
}

export function parseManual(v: unknown): ManualPrice | string {
  if (!isObj(v) || !str(v.id) || !amount(v.brl)) return 'preço informado inválido';
  return { id: str(v.id), brl: v.brl, updatedAt: str(v.updatedAt) || new Date().toISOString() };
}

export function parseDay(v: unknown): PortfolioDay | string {
  if (!isObj(v) || !isIsoDate(str(v.date))) return 'data inválida';
  if (!amountOrNull(v.brl) || !amountOrNull(v.usd) || !amountOrNull(v.costBrl) || !amountOrNull(v.costUsd) || !amount(v.copies)) return 'valor inválido';
  return { date: str(v.date), brl: v.brl, usd: v.usd, costBrl: v.costBrl, costUsd: v.costUsd, copies: v.copies };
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

export function assertHistory(v: unknown): asserts v is PriceHistory {
  if (!isObj(v) || v.schema !== 1 || !Array.isArray(v.dates) || !Array.isArray(v.usdBrl) || !isObj(v.values)) throw new Error('Histórico de preços em formato desconhecido');
}

/** Câmbio absurdo ou malformado é tratado como ausente. */
export const isFx = (v: unknown): v is FxRate => isObj(v) && typeof v.usdBrl === 'number' && v.usdBrl > 0.5 && v.usdBrl < 100 && isIsoDate(str(v.date));

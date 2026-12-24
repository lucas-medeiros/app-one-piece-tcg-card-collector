/**
 * Adaptador do tcgcsv.com, espelho diário e público do catálogo do TCGplayer (categoria 68 = One Piece Card Game).
 * Regras de uso do site: User-Agent identificável, ~100 ms entre chamadas e não baixar de novo o que não mudou.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import corrections from './corrections.json' with { type: 'json' };
import type { Card, CardSet, CardType, Catalog, Finish, PriceFile, Printing, SealedKind, SealedProduct, SetKind, VariantKind } from '../../src/domain/types';

const BASE = 'https://tcgcsv.com';
const CATEGORY = `${BASE}/tcgplayer/68`;
export const HEADERS = { 'User-Agent': 'ConvesCatalogBuilder/1.0.0', Accept: 'application/json' };

export interface Group { groupId: number; name: string; abbreviation: string; publishedOn: string }
export interface Product {
  productId: number; groupId: number; name: string; imageCount?: number;
  extendedData?: { name: string; value: string }[];
}
export interface Price { productId: number; subTypeName: string; marketPrice: number | null }
export interface Raw { updatedAt: string; groups: Group[]; products: Product[]; prices: Price[] }

async function get(url: string): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      const r = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(30_000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.text();
    } catch (e) {
      if (attempt === 4) throw new Error(`Falha ao baixar ${url}: ${e instanceof Error ? e.message : e}`);
      await new Promise((ok) => setTimeout(ok, attempt * 2000));
    }
  }
}

export async function download(cacheRoot = '.cache/tcgcsv'): Promise<Raw> {
  const updatedAt = (await get(`${BASE}/last-updated.txt`)).trim();
  const dir = `${cacheRoot}/${updatedAt.replace(/[^\dT]/g, '')}`;
  await mkdir(dir, { recursive: true });
  const results = async <T,>(name: string, url: string): Promise<T[]> => {
    const file = `${dir}/${name}.json`;
    if (!existsSync(file)) {
      const body = await get(url);
      if (!Array.isArray(JSON.parse(body).results)) throw new Error(`Resposta inesperada de ${url}`);
      await writeFile(file, body);
      await new Promise((ok) => setTimeout(ok, 110));
    }
    return JSON.parse(await readFile(file, 'utf8')).results;
  };
  const groups = await results<Group>('groups', `${CATEGORY}/groups`);
  const products: Product[] = [], prices: Price[] = [];
  for (const g of groups) {
    products.push(...(await results<Product>(`products_${g.groupId}`, `${CATEGORY}/${g.groupId}/products`)));
    prices.push(...(await results<Price>(`prices_${g.groupId}`, `${CATEGORY}/${g.groupId}/prices`)));
  }
  return { updatedAt, groups, products, prices };
}

const PREFIX = /(?:OP|EB|ST|PRB)-?\d{2}/g;

export function toSet(g: Group): CardSet {
  const code = g.abbreviation.replace(/\b(OP|EB|ST|PRB)-(\d{2})/g, '$1$2');
  const special = /\s|^(OP-|LT|SD)/.test(g.abbreviation); // pré-lançamento, eventos, promos, demo, kits
  const kind: SetKind = special ? 'promo' : code.startsWith('PRB') ? 'premium' : code.startsWith('ST') ? 'starter' : code.startsWith('EB') ? 'extra' : code.startsWith('OP') ? 'booster' : 'promo';
  const name = g.name.replace(/^(?:(?:OP|EB|ST|PRB|LT|SD)-?\d{2}(?:-EB\d{2})?):\s*/, '').replace(/^(?:Starter Deck \d+|Extra Booster|Premium Booster)\s*:?\s+/, '').replace(/^-(.+)-(?=$|\s)/, '$1').trim();
  return {
    id: `tcg:${g.groupId}`, code, name, kind, releaseDate: g.publishedOn.slice(0, 10), language: 'EN',
    // Decks e premium boosters são feitos de reimpressões: ali todo código conta.
    ownPrefixes: kind === 'booster' || kind === 'extra' ? (code.match(PREFIX) ?? []) : [],
  };
}

const NOT_VARIANT = /^(?:\d{3}|[A-Z]{1,3}\d{0,2}-\d{3}|.+ Deck|(?:ST|OP|EB|PRB)-?\d{2})$/;

/** "Shanks (OP01-120) (Alternate Art)" → nome "Shanks", variante "Alternate Art". Parênteses colados fazem parte do nome: "Mr.3(Galdino)". */
export function splitName(raw: string): { name: string; label: string } {
  const labels: string[] = [];
  const name = raw
    .replace(/\s*(\((?:Alternate Art|Parallel|Manga|SP|Reprint)\))/g, ' $1')
    .replace(/\s+-\s+[A-Z]{1,3}\d{0,2}-\d{3}\b/, '')
    .replace(/\s+[([]([^)\]]+)[)\]]/g, (_, l: string) => { labels.push(l.trim()); return ''; });
  return { name: name.replace(/\s+/g, ' ').trim(), label: labels.filter((l) => !NOT_VARIANT.test(l)).join(' · ') };
}

export function classify(label: string, rarity: string, setKind: SetKind): VariantKind {
  if (/\bserial/i.test(label)) return 'serial';
  if (/\bmanga\b/i.test(label)) return 'manga';
  if (rarity === 'TR' || /\bTR\b/.test(label)) return 'treasure';
  if (/\bSP\b|wanted poster/i.test(label)) return 'sp';
  if (setKind === 'promo') return 'promo';
  if (/alternate art|parallel|full art|\bgold\b/i.test(label)) return 'parallel';
  if (/foil/i.test(label)) return 'foil';
  if (/reprint/i.test(label)) return 'reprint';
  return label ? 'promo' : 'base';
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", rsquo: '’', ndash: '–', mdash: '—' };

export const plainText = (html: string) =>
  html.replace(/\r?\n/g, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&(#?\w+);/g, (m, k: string) => ENTITIES[k] ?? m)
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();

const KEYWORDS = ['Rush', 'Rush: Character', 'Blocker', 'Double Attack', 'Banish', 'Unblockable', 'On Play', 'When Attacking', 'Activate: Main', 'Main', 'Counter', 'Trigger',
  'On K.O.', 'On Block', "On Your Opponent's Attack", 'End of Your Turn', 'Your Turn', "Opponent's Turn", 'Once Per Turn'];

export function keywordsOf(text: string): string[] {
  const tags = new Set([...text.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]!.replace(/’/g, "'").replace(/:\s*/, ': ').trim()));
  const found = KEYWORDS.filter((k) => tags.has(k));
  if (/DON!! x\d/.test(text)) found.push('DON!! x');
  return found;
}

const list = (s: string | undefined) => (s ?? '').split(';').map((x) => x.trim()).filter(Boolean);
const int = (s: string | undefined) => (s !== undefined && /^\d+$/.test(s) ? Number(s) : null);

const finishOf = (p: Price): Finish | null => (p.subTypeName === 'Foil' ? 'foil' : p.subTypeName === 'Normal' ? 'normal' : null);

export function priceValues(rows: Price[]): PriceFile['values'] {
  const values: PriceFile['values'] = {};
  for (const p of rows) {
    const finish = finishOf(p);
    if (finish && p.marketPrice !== null && p.marketPrice > 0) (values[`tcg:${p.productId}`] ??= {})[finish] = p.marketPrice;
  }
  return values;
}

export function sealedKind(name: string): SealedKind {
  if (/\b(?:Box|Display|Vol\. \d+) Case\b/i.test(name)) return 'case';
  if (/\bPack\b/i.test(name) && !/\b(?:Display|Set)\b/i.test(name)) return 'pack';
  if (/\b(?:Booster Box|Display)\b|^Extra Booster:.* Box$/i.test(name)) return 'box';
  if (/\b(?:Starter|Ultra) Decks?\b/i.test(name)) return 'deck';
  return 'other';
}

export function normalize(raw: Raw): { catalog: Catalog; prices: PriceFile } {
  const sets = new Map(raw.groups.map((g) => [g.groupId, toSet(g)]));
  const values = priceValues(raw.prices);
  const finishes = new Map<number, Finish[]>();
  for (const p of raw.prices) {
    const finish = finishOf(p);
    if (!finish) continue;
    const known = finishes.get(p.productId) ?? [];
    finishes.set(p.productId, finish === 'normal' ? [finish, ...known] : [...known, finish]);
  }

  const cards = new Map<string, { card: Card; score: number }>();
  const printings: Printing[] = [];
  const sealed: SealedProduct[] = [];
  for (const p of raw.products) {
    const x = Object.fromEntries((p.extendedData ?? []).map((e) => [e.name, e.value])) as Record<string, string | undefined>;
    const set = sets.get(p.groupId);
    if (!set) continue;
    const imageId = p.imageCount === 0 ? null : String(p.productId);
    if (!x.Rarity) {
      sealed.push({ id: `tcg:${p.productId}`, name: p.name.trim(), setId: set.id, kind: sealedKind(p.name), imageId });
      continue;
    }
    const don = x.Rarity === 'DON!!' || x.CardType === 'DON!!' || p.name.startsWith('DON!!');
    const numbered = !don && /^(?:(?:OP|EB|ST|PRB)\d{2}|P)-\d{3}$/.test(x.Number ?? '');
    const { name, label } = splitName(p.name);
    const code = numbered ? x.Number! : `${don ? 'DON' : 'SN'}-${p.productId}`;
    let kind = classify(label, x.Rarity, set.kind);
    if (don && kind === 'promo' && set.kind !== 'promo') kind = 'base'; // no DON!!, o rótulo é o personagem da arte
    const text = plainText(x.Description ?? '');
    const counter = int(x.Counterplus);
    const type: CardType = don ? 'DON!!' : (['Leader', 'Character', 'Event', 'Stage'] as const).find((t) => t === x.CardType) ?? (x.Rarity === 'L' ? 'Leader' : 'Other');
    const fights = type === 'Leader' || type === 'Character';
    const card: Card = {
      code, numbered, name: don ? 'DON!!' : name, type, colors: list(x.Color).sort(), cost: type === 'Leader' ? null : int(x.Cost), life: type === 'Leader' ? int(x.Life) : null, power: fights ? int(x.Power) : null,
      counter: type === 'Character' && (counter === 1000 || counter === 2000) ? counter : null, // a fonte tem valores digitados errado (1 a 7, 9000)
      attributes: list(x.Attribute).sort(), traits: list(x.Subtypes).map((t) => (t === 'Film' ? 'FILM' : t)), text, keywords: keywordsOf(text),
    };
    // Atributos vêm da impressão mais completa, com preferência para a versão comum.
    const score = [card.cost ?? card.life, card.power, card.counter, card.text || null, card.colors[0], card.attributes[0], card.traits[0]].filter((v) => v != null).length * 2 + Number(kind === 'base');
    const current = cards.get(code);
    if (!current || score > current.score) cards.set(code, { card, score });
    printings.push({
      id: `tcg:${p.productId}`, cardCode: code, setId: set.id, kind, label, rarity: don ? 'DON!!' : x.Rarity,
      finishes: finishes.get(p.productId) ?? [], imageId, externalIds: { tcgplayer: p.productId },
    });
  }
  const known = new Set([...printings, ...sealed].map((p) => p.id));
  for (const id of Object.keys(values)) if (!known.has(id)) delete values[id];
  const cdn = 'https://tcgplayer-cdn.tcgplayer.com/product/{id}_';
  return {
    catalog: {
      schema: 1, sets: [...sets.values()].sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || a.code.localeCompare(b.code)),
      cards: [...cards.values()].map(({ card }) => ({ ...card, ...(corrections as Record<string, Partial<Card>>)[card.code] })), printings, sealed,
      images: { small: `${cdn}200w.jpg`, medium: `${cdn}400w.jpg`, large: `${cdn}in_1000x1000.jpg` },
    },
    prices: { schema: 1, source: 'TCGplayer (market price) via TCGCSV', updatedAt: raw.updatedAt, currency: 'USD', values },
  };
}

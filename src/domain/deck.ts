import { parseLine } from './bulk';
import { defaultPrinting, type CatalogIndex, type Entry } from './catalogIndex';
import type { Owned } from './collection';
import { inStandard, oldestBlock, REGULATION, type Format, type Regulation } from './regulation';
import { fold, foldCode } from './text';
import type { Card, CardType, Deck, DeckCard } from './types';
import { quote, type Pricing } from './value';

export const DECK_SIZE = 50;
export const MAX_COPIES = 4;

export const newDeck = (name: string, format: Format, over: Partial<Pick<Deck, 'leader' | 'cards'>> = {}, now = new Date().toISOString(), id: string = crypto.randomUUID()): Deck =>
  ({ id, name, format, leader: null, cards: [], note: '', createdAt: now, updatedAt: now, ...over });

export const cardOf = (ix: CatalogIndex, code: string): Card | undefined => ix.byCode.get(code)?.[0]?.card;
export const deckTotal = (d: Pick<Deck, 'cards'>) => d.cards.reduce((n, c) => n + c.quantity, 0);
export const quantityIn = (d: Pick<Deck, 'cards'>, code: string) => d.cards.find((c) => c.code === code)?.quantity ?? 0;

/** Soma ou tira cópias. O limite é conferido aqui, junto da gravação: o botão só desliga depois dela, e toques rápidos passariam. */
export function changeCopies(d: Deck, card: Pick<DeckCard, 'code' | 'name'>, by: number, max = DECK_SIZE): Deck {
  const now = quantityIn(d, card.code);
  // Uma lista importada pode ter cópias demais: somar não aumenta, mas também não corta.
  const quantity = Math.max(0, by > 0 ? Math.max(now, Math.min(max, now + by)) : now + by);
  const rest = d.cards.filter((c) => c.code !== card.code);
  return { ...d, cards: quantity ? [...rest, { code: card.code, name: card.name, quantity }] : rest };
}

// ---- Regras ----

const MAIN: readonly CardType[] = ['Character', 'Event', 'Stage'];
const ANY_NUMBER = /any number of this card in your deck/i;
export const maxCopies = (c: Pick<Card, 'text'> | undefined) => (c && ANY_NUMBER.test(c.text) ? DECK_SIZE : MAX_COPIES);

export interface LeaderRules {
  don: number;
  /** Por que a carta não entra no deck deste Leader; null quando entra. */
  refuse: (c: Card) => string | null;
  /** O Leader muda a montagem de um jeito que o app não sabe conferir. */
  unread: boolean;
}

const KIND: Record<string, CardType | null> = { cards: null, characters: 'Character', events: 'Event', stages: 'Stage' };
const KIND_NAME: Record<string, string> = { cards: 'cartas', characters: 'Characters', events: 'Events', stages: 'Stages' };

/** Lê do texto do Leader as restrições de montagem (regra 5-1-2-4), para valerem também em Leaders futuros com a mesma redação. */
export function leaderRules(leader: Card): LeaderRules {
  const onlyTrait = /you can only include ["“{[]([^"”}\]]+)["”}\]] type cards in your deck/i.exec(leader.text)?.[1];
  const costCap = /cannot include (cards|characters|events|stages) with a cost of (\d+) or more in your deck/i.exec(leader.text);
  const don = /your DON!! deck consists of (\d+) cards/i.exec(leader.text)?.[1];
  const capKind = costCap?.[1]!.toLowerCase();
  const capCost = Number(costCap?.[2]);
  return {
    don: don ? Number(don) : 10,
    unread: !onlyTrait && !costCap && /(only|cannot|can't|must) include[^.]*in your deck/i.test(leader.text),
    refuse: (c) => {
      if (!c.colors.some((x) => leader.colors.includes(x))) return 'cor diferente da do Leader';
      if (onlyTrait && !c.traits.some((t) => fold(t) === fold(onlyTrait))) return `este Leader só aceita cartas ${onlyTrait}`;
      if (capKind && (KIND[capKind] === null || KIND[capKind] === c.type) && (c.cost ?? 0) >= capCost) return `este Leader não aceita ${KIND_NAME[capKind]} de custo ${capCost} ou mais`;
      return null;
    },
  };
}

export interface Issue { level: 'error' | 'warning'; text: string; codes: string[] }
export interface RuleContext { today: string; regulation?: Regulation }

const names = (list: { code: string; name: string }[]) => list.map((c) => `${c.code} ${c.name}`).join(', ');

/** Tudo o que impede o deck de ir para a mesa (erros) e o que o app não consegue garantir (avisos). */
export function validateDeck(d: Deck, ix: CatalogIndex, { today, regulation: r = REGULATION }: RuleContext): Issue[] {
  const issues: Issue[] = [];
  const add = (level: Issue['level'], list: { code: string; name: string }[], text: string) => {
    if (list.length) issues.push({ level, text: `${text}: ${names(list)}.`, codes: list.map((c) => c.code) });
  };
  const total = deckTotal(d);
  const leader = d.leader && cardOf(ix, d.leader.code);
  if (!d.leader) issues.push({ level: 'error', text: 'Falta escolher o Leader.', codes: [] });
  else if (leader && leader.type !== 'Leader') issues.push({ level: 'error', text: `${leader.code} ${leader.name} não é um Leader.`, codes: [leader.code] });
  if (total !== DECK_SIZE) issues.push({ level: 'error', text: total < DECK_SIZE ? `${DECK_SIZE - total === 1 ? 'Falta 1 carta' : `Faltam ${DECK_SIZE - total} cartas`} para ${DECK_SIZE}.` : `${total - DECK_SIZE === 1 ? 'Sobra 1 carta' : `Sobram ${total - DECK_SIZE} cartas`}: o deck tem ${DECK_SIZE}.`, codes: [] });

  const known = d.cards.flatMap((c) => { const card = cardOf(ix, c.code); return card ? [{ ...c, card }] : []; });
  add('error', known.filter((c) => !MAIN.includes(c.card.type)), 'Não entram entre as 50 cartas');
  const main = known.filter((c) => MAIN.includes(c.card.type));
  add('error', d.cards.filter((c) => !(c.code in r.restricted) && c.quantity > maxCopies(cardOf(ix, c.code))), `Mais de ${MAX_COPIES} cópias do mesmo código`);
  if (leader?.type === 'Leader') {
    const rules = leaderRules(leader);
    for (const [why, list] of Map.groupBy(main, (c) => rules.refuse(c.card))) if (why) add('error', list, why[0]!.toUpperCase() + why.slice(1));
    if (rules.unread) issues.push({ level: 'warning', text: 'O texto do Leader muda a montagem do deck de um jeito que o app não confere. Leia a carta.', codes: [leader.code] });
  }

  const all = d.leader ? [{ ...d.leader, quantity: 1 }, ...d.cards] : d.cards;
  const has = new Map(all.map((c) => [c.code, c]));
  add('error', all.filter((c) => r.banned.includes(c.code)), 'Banidas');
  for (const [a, b] of r.pairs) if (has.has(a) && has.has(b)) add('error', [has.get(a)!, has.get(b)!], 'Par proibido no mesmo deck');
  add('error', all.filter((c) => c.quantity > (r.restricted[c.code] ?? Infinity)), 'Restritas, com cópias demais');
  if (d.format === 'standard') {
    add('error', all.filter((c) => inStandard(c.code, today, r) === false), `Fora do Standard (bloco anterior ao ${oldestBlock(today)})`);
    add('warning', all.filter((c) => inStandard(c.code, today, r) === null), 'Bloco não confirmado; confira o número no canto da carta');
  }
  add('warning', all.filter((c) => !ix.byCode.has(c.code)), 'Fora do catálogo, sem conferência');
  return issues.sort((a, b) => Number(a.level === 'warning') - Number(b.level === 'warning'));
}

// ---- Montagem ----

export interface PoolFilter { query: string; type: CardType | null; cost: number | null; counter: number | null; ownedOnly: boolean }
export const NO_POOL_FILTER: PoolFilter = { query: '', type: null, cost: null, counter: null, ownedOnly: false };

/** Dobrar texto é o passo caro da busca; cada carta passa por ele uma vez só. */
const haystacks = new WeakMap<Card, string>();
const haystack = (c: Card) => {
  let h = haystacks.get(c);
  if (h === undefined) haystacks.set(c, (h = ` ${fold(`${c.name} ${c.traits.join(' ')} ${c.text}`)}`));
  return h;
};

/** Cartas que podem entrar no deck, uma por código, já sem as que o Leader, a lista de banidas ou o formato recusam. */
export function deckPool(d: Deck, ix: CatalogIndex, f: PoolFilter, ownedByCode: ReadonlyMap<string, number>, { today, regulation: r = REGULATION }: RuleContext): Card[] {
  const leader = d.leader && cardOf(ix, d.leader.code);
  const rules = leader ? leaderRules(leader) : null;
  const words = fold(f.query).split(' ').filter(Boolean), code = foldCode(f.query);
  const refused = new Set([...r.banned, ...r.pairs.flatMap(([a, b]) => (a === leader?.code ? [b] : b === leader?.code ? [a] : []))]);
  return ix.catalog.cards.filter((c) => {
    if (!MAIN.includes(c.type) || !ix.byCode.has(c.code) || rules?.refuse(c) || refused.has(c.code)) return false;
    if (d.format === 'standard' && inStandard(c.code, today, r) === false) return false;
    if (f.type && c.type !== f.type) return false;
    if (f.cost !== null && (f.cost === LAST_COST ? (c.cost ?? 0) < LAST_COST : c.cost !== f.cost)) return false;
    if (f.counter !== null && !(c.type === 'Character' && (c.counter ?? 0) === f.counter)) return false;
    if (f.ownedOnly && !ownedByCode.get(c.code)) return false;
    if (!words.length) return true;
    // Nome, característica ou texto: em deck se procura tanto "Straw Hat Crew" quanto "Blocker".
    const text = haystack(c);
    return (/\d/.test(code) && foldCode(c.code).includes(code)) || words.every((w) => text.includes(` ${w}`));
  }).sort(byPlay);
}

const TYPE_ORDER: Partial<Record<CardType, number>> = { Leader: 0, Character: 1, Event: 2, Stage: 3 };
const byPlay = (a: Card, b: Card) =>
  (TYPE_ORDER[a.type] ?? 4) - (TYPE_ORDER[b.type] ?? 4) || (a.cost ?? 0) - (b.cost ?? 0) || a.code.localeCompare(b.code);

export interface DeckLine extends DeckCard { card: Card | undefined }
/** Characters, Events e Stages, cada grupo por custo; o que saiu do catálogo vai para o fim. */
export const deckLines = (d: Deck, ix: CatalogIndex): DeckLine[] =>
  d.cards.map((c) => ({ ...c, card: cardOf(ix, c.code) }))
    .sort((a, b) => (a.card && b.card ? byPlay(a.card, b.card) : Number(!a.card) - Number(!b.card) || a.code.localeCompare(b.code)));

// ---- Números ----

export const LAST_COST = 10;
export interface DeckStats {
  /** Índice é o custo; o último soma 10 ou mais. */
  curve: number[];
  averageCost: number | null;
  counters: { none: number; k1: number; k2: number; events: number };
  types: Record<'Character' | 'Event' | 'Stage', number>;
  triggers: number;
}

export function deckStats(d: Deck, ix: CatalogIndex): DeckStats {
  const s: DeckStats = { curve: Array<number>(LAST_COST + 1).fill(0), averageCost: null, counters: { none: 0, k1: 0, k2: 0, events: 0 }, types: { Character: 0, Event: 0, Stage: 0 }, triggers: 0 };
  let cost = 0, n = 0;
  for (const { quantity: q, card: c } of deckLines(d, ix)) {
    if (!c || !MAIN.includes(c.type)) continue;
    s.types[c.type as keyof DeckStats['types']] += q;
    s.curve[Math.min(c.cost ?? 0, LAST_COST)]! += q;
    cost += (c.cost ?? 0) * q;
    n += q;
    if (c.type === 'Character') s.counters[(c.counter ?? 0) >= 2000 ? 'k2' : c.counter ? 'k1' : 'none'] += q;
    else if (c.type === 'Event' && c.keywords.includes('Counter')) s.counters.events += q;
    if (c.keywords.includes('Trigger')) s.triggers += q;
  }
  if (n) s.averageCost = cost / n;
  return s;
}

// ---- O que falta ----

/** Cópias por código, somando todas as variantes: para jogar, qualquer arte serve. */
export function ownedPerCode(ix: CatalogIndex, owned: ReadonlyMap<string, Owned>): Map<string, number> {
  const m = new Map<string, number>();
  for (const [id, o] of owned) {
    const code = ix.byId.get(id)?.card.code ?? o.lots[0]!.snapshot.code;
    m.set(code, (m.get(code) ?? 0) + o.total);
  }
  return m;
}

export interface MissingLine { code: string; name: string; missing: number; cheapest: Entry | null; unit: number | null }
export interface Coverage { need: number; have: number; missing: MissingLine[]; cost: number; unpriced: number }

/** Quanto do deck (com o Leader) já existe na coleção e quanto custa o resto, pela variante mais barata de cada código. */
export function deckCoverage(d: Deck, ix: CatalogIndex, ownedByCode: ReadonlyMap<string, number>, p: Pricing): Coverage {
  const lines = [...(d.leader ? [{ ...d.leader, quantity: 1 }] : []), ...deckLines(d, ix)];
  const c: Coverage = { need: 0, have: 0, missing: [], cost: 0, unpriced: 0 };
  for (const l of lines) {
    const have = Math.min(l.quantity, ownedByCode.get(l.code) ?? 0), missing = l.quantity - have;
    c.need += l.quantity;
    c.have += have;
    if (!missing) continue;
    const entries = ix.byCode.get(l.code) ?? [];
    let cheapest: Entry | null = null, unit: number | null = null;
    for (const e of entries) {
      const q = quote(p, e.printing.id);
      if (q && (unit === null || q.value < unit)) { cheapest = e; unit = q.value; }
    }
    c.missing.push({ code: l.code, name: l.name, missing, cheapest: cheapest ?? defaultPrinting(entries) ?? null, unit });
    if (unit === null) c.unpriced += missing;
    else c.cost += unit * missing;
  }
  return c;
}

// ---- Texto ----

/** Formato do OPTCGSim: uma linha por código, "4xOP01-016", com o Leader primeiro. */
export const deckText = (d: Deck, ix: CatalogIndex): string =>
  [...(d.leader ? [`1x${d.leader.code}`] : []), ...deckLines(d, ix).map((c) => `${c.quantity}x${c.code}`)].join('\n');

export interface ParsedDeck { leader: Deck['leader']; cards: DeckCard[]; /** Linhas sem código (títulos, comentários). */ ignored: string[]; problems: { raw: string; reason: string }[] }

/** Lê listas do OPTCGSim e as variações comuns: "4 OP01-016 Nami", "4x Nami (OP01-016)", "OP01-016 x4" e listas entre colchetes com um código por cópia. */
export function parseDeck(text: string, ix: CatalogIndex): ParsedDeck {
  const out: ParsedDeck = { leader: null, cards: [], ignored: [], problems: [] };
  const flat = text.trim();
  const lines = (/^\[[\s\S]*\]$/.test(flat) || !flat.includes('\n') ? flat.replace(/[[\]"']/g, ' ').split(/[,;\n]/) : flat.split('\n')).map((l) => l.trim()).filter(Boolean);
  const cards = new Map<string, DeckCard>();
  for (const raw of lines) {
    const l = parseLine(raw);
    if (!l.code) { out.ignored.push(raw); continue; }
    if (l.error) { out.problems.push({ raw, reason: l.error }); continue; }
    const card = cardOf(ix, l.code);
    if (!card) { out.problems.push({ raw, reason: 'Código não existe no catálogo' }); continue; }
    if (card.type === 'Leader' && !out.leader) { out.leader = { code: card.code, name: card.name }; continue; }
    if (card.type === 'Leader') { out.problems.push({ raw, reason: 'O deck já tem um Leader' }); continue; }
    const quantity = (cards.get(card.code)?.quantity ?? 0) + l.quantity;
    if (quantity > DECK_SIZE) { out.problems.push({ raw, reason: `Mais de ${DECK_SIZE} cópias` }); continue; }
    cards.set(card.code, { code: card.code, name: card.name, quantity });
  }
  out.cards = [...cards.values()];
  return out;
}

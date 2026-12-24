import { describe, expect, it } from 'vitest';
import { parseBulk } from '../domain/bulk';
import { indexCatalog } from '../domain/catalogIndex';
import { groupOwned, newItem } from '../domain/collection';
import { changeCopies, deckCoverage, deckPool, deckStats, deckText, deckTotal, leaderRules, newDeck, NO_POOL_FILTER, ownedPerCode, parseDeck, validateDeck } from '../domain/deck';
import { blockOf, inStandard, oldestBlock, type Regulation } from '../domain/regulation';
import type { Card, Catalog, Deck, Printing } from '../domain/types';
import { pricingFor } from '../domain/value';
import { sampleCatalog, samplePrices } from './sample';

/** AMOSTRA FICTÍCIA: cartas e regulamento inventados. */
const make = (n: number, over: Partial<Card> = {}): Card => ({
  code: `OP92-${String(n).padStart(3, '0')}`, numbered: true, name: `Fictícia ${n}`, type: 'Character', colors: ['Red'], cost: 2, life: null, power: 3000, counter: 1000,
  attributes: [], traits: ['Tripulação Fictícia'], text: '', keywords: [], ...over,
});
const lead = (n: number, text = '', colors = ['Red', 'Green']) => make(n, { type: 'Leader', colors, cost: null, life: 5, counter: null, text });
const cards = [
  lead(1), lead(2, 'Under the rules of this game, you can only include {Frota Fictícia} type cards in your deck.'),
  lead(3, 'Under the rules of this game, you cannot include Events with a cost of 2 or more in your deck and at the start of the game, draw.'),
  lead(4, 'Under the rules of this game, you cannot include cards with a cost of 5 or more in your deck.'),
  lead(5, "Under the rules of this game, your DON!! deck consists of 6 cards."), lead(6, 'You must include 3 odd things in your deck.'),
  ...Array.from({ length: 14 }, (_, i) => make(10 + i)),
  make(30, { colors: ['Blue'] }), make(31, { text: 'Under the rules of this game, you may have any number of this card in your deck.' }),
  make(32, { type: 'Event', cost: 2, counter: null, keywords: ['Counter', 'Trigger'] }), make(33, { type: 'Stage', cost: 1, counter: null, colors: ['Green'] }),
  make(34, { cost: 12, counter: 2000, traits: ['Frota Fictícia'] }), make(35, { cost: 0, counter: null, text: '[Blocker] Exemplo' }), make(36, { type: 'Event', cost: 1, counter: null }),
];
const print = (c: Card, id = c.code): Printing => ({ id, cardCode: c.code, setId: 'x:1', kind: 'base', label: '', rarity: 'C', finishes: ['normal'], imageId: null, externalIds: {} });
const catalog: Catalog = { ...sampleCatalog, cards: [...sampleCatalog.cards, ...cards], printings: [...sampleCatalog.printings, ...cards.map((c) => print(c)), { ...print(cards[6]!, 'arte-2'), kind: 'parallel', label: 'Alternate Art' }] };
const ix = indexCatalog(catalog);
const regulation: Regulation = { effectiveFrom: '2099-01-01', checkedAt: '2099-01-01', url: '', banned: [], pairs: [], restricted: {}, blocks: { OP92: 5, OP91: 1 }, blockOverrides: {} };
const ctx = { today: '2026-12-24', regulation };
const of = (leader: number | null, list: [number, number][], format: Deck['format'] = 'standard') => {
  const ref = (n: number) => ({ code: `OP92-${String(n).padStart(3, '0')}`, name: `Fictícia ${n}` });
  return newDeck('Teste', format, { leader: leader === null ? null : ref(leader), cards: list.map(([n, quantity]) => ({ ...ref(n), quantity })) }, '2099-01-01T00:00:00Z', 'd1');
};
/** 12 códigos × 4 + 1 código × 2 = 50. */
const fifty: [number, number][] = [...Array.from({ length: 12 }, (_, i): [number, number] => [10 + i, 4]), [22, 2]];
const errors = (d: Deck, r = regulation) => validateDeck(d, ix, { ...ctx, regulation: r }).filter((i) => i.level === 'error').map((i) => i.text);
const swap = (n: number, q = 2): [number, number][] => [...fifty.slice(0, 12), ...(q < 2 ? [[22, 2 - q] as [number, number]] : []), [n, q]];

describe('validação do deck', () => {
  it('aceita 1 Leader e 50 cartas', () => expect(validateDeck(of(1, fifty), ix, ctx)).toEqual([]));
  it('cobra Leader e as 50 cartas', () => {
    expect(errors(of(null, fifty))).toEqual(['Falta escolher o Leader.']);
    expect(errors(of(1, fifty.slice(0, 12)))).toEqual(['Faltam 2 cartas para 50.']);
    expect(errors(of(1, [...fifty, [23, 1]]))).toEqual(['Sobra 1 carta: o deck tem 50.']);
    expect(errors(of(10, fifty))[0]).toMatch(/não é um Leader/);
  });
  it('limita a 4 cópias por código, salvo quando a carta libera', () => {
    expect(errors(of(1, [[10, 5], ...fifty.slice(1, 12), [22, 1]]))).toEqual([expect.stringMatching(/^Mais de 4 cópias.*OP92-010/)]);
    expect(errors(of(1, [[31, 50]]))).toEqual([]);
  });
  it('recusa cor diferente e Leader entre as 50', () => {
    expect(errors(of(1, swap(30)))).toEqual([expect.stringMatching(/^Cor diferente.*OP92-030/)]);
    expect(errors(of(1, swap(2)))).toEqual([expect.stringMatching(/^Não entram entre as 50.*OP92-002/)]);
  });
  it('aplica as restrições escritas no Leader', () => {
    expect(errors(of(2, [[34, 4]]))).toEqual(['Faltam 46 cartas para 50.']);
    expect(errors(of(2, fifty))).toEqual([expect.stringMatching(/só aceita cartas Frota Fictícia/)]);
    expect(errors(of(3, swap(32)))).toEqual([expect.stringMatching(/não aceita Events de custo 2 ou mais.*OP92-032/)]);
    expect(errors(of(3, swap(36)))).toEqual([]);
    expect(errors(of(4, swap(34)))).toEqual([expect.stringMatching(/não aceita cartas de custo 5 ou mais.*OP92-034/)]);
    expect([1, 5].map((n) => leaderRules(cards[n - 1]!).don)).toEqual([10, 6]);
  });
  it('avisa quando o Leader tem regra que o app não entende', () => {
    expect(validateDeck(of(6, fifty), ix, ctx)).toEqual([expect.objectContaining({ level: 'warning', codes: ['OP92-006'] })]);
  });
  it('aplica banidas, restritas e pares, também com o Leader', () => {
    expect(errors(of(1, fifty), { ...regulation, banned: ['OP92-010', 'OP92-001'] })).toEqual([expect.stringMatching(/^Banidas: OP92-001.*OP92-010/)]);
    expect(errors(of(1, fifty), { ...regulation, restricted: { 'OP92-010': 1 } })).toEqual([expect.stringMatching(/^Restritas/)]);
    expect(errors(of(1, fifty), { ...regulation, pairs: [['OP92-011', 'OP92-012']] })).toHaveLength(1);
    expect(errors(of(1, fifty), { ...regulation, pairs: [['OP92-001', 'OP92-012'], ['OP92-010', 'OP92-034']] })).toHaveLength(1);
  });
  it('confere o bloco só no Standard e avisa quando não o conhece', () => {
    const old = { ...regulation, blocks: { OP92: 1 } }, unknown = { ...regulation, blocks: {} };
    expect(errors(of(1, fifty), old)).toEqual([expect.stringMatching(/^Fora do Standard \(bloco anterior ao 2\)/)]);
    expect(errors(of(1, fifty, 'extra'), old)).toEqual([]);
    expect(validateDeck(of(1, fifty), ix, { ...ctx, regulation: unknown })).toEqual([expect.objectContaining({ level: 'warning' })]);
  });
  it('avisa quando a carta saiu do catálogo', () => {
    const d = of(1, [...fifty.slice(0, 12), [99, 2]]);
    expect(validateDeck(d, ix, ctx).map((i) => [i.level, i.codes])).toEqual([['warning', ['OP92-099']]]);
  });
});

describe('regulamento', () => {
  it('troca o bloco mais antigo do Standard em 1º de abril', () => {
    expect(['2026-04-01', '2027-03-31', '2027-04-01'].map(oldestBlock)).toEqual([2, 2, 3]);
  });
  it('conhece os blocos por set e as exceções anunciadas', () => {
    expect(['OP01-001', 'OP05-001', 'OP12-001', 'OP18-001', 'ST29-001', 'OP01-120', 'OP04-016', 'OP99-001', 'P-080'].map((c) => blockOf(c))).toEqual([1, 2, 3, 5, 4, 'X', 4, null, null]);
    expect([inStandard('OP01-001', ctx.today), inStandard('OP01-120', ctx.today), inStandard('OP99-001', ctx.today)]).toEqual([false, true, null]);
  });
});

describe('montagem', () => {
  it('soma e tira cópias sem ficar negativo', () => {
    let d = of(1, []);
    d = changeCopies(changeCopies(d, { code: 'A', name: 'a' }, 3), { code: 'A', name: 'a' }, -1);
    expect(deckTotal(d)).toBe(2);
    expect(changeCopies(d, { code: 'A', name: 'a' }, -5).cards).toEqual([]);
    expect(deckTotal(changeCopies(d, { code: 'A', name: 'a' }, 9, 4))).toBe(4);
    expect(deckTotal(changeCopies(changeCopies(d, { code: 'A', name: 'a' }, 4), { code: 'A', name: 'a' }, 1, 4))).toBe(6);
  });
  it('a busca só oferece o que o Leader e o formato aceitam', () => {
    const codes = (leader: number, f = {}, r = regulation) => deckPool(of(leader, []), ix, { ...NO_POOL_FILTER, ...f }, new Map([['OP92-033', 1]]), { ...ctx, regulation: r }).map((c) => c.code);
    expect(codes(2)).toEqual(['OP92-034']);
    expect(codes(1)).not.toContain('OP92-030');
    expect(codes(1)).not.toContain('OP91-002'); // bloco 1
    expect(codes(1, { query: 'blocker' })).toEqual(['OP92-035']);
    expect(codes(1, { query: 'op92-01' })).toHaveLength(10);
    expect(codes(1, { cost: 10 })).toEqual(['OP92-034']);
    expect(codes(1, { type: 'Event', cost: 1 })).toEqual(['OP92-036']);
    expect(codes(1, { ownedOnly: true })).toEqual(['OP92-033']);
    expect(codes(1, { counter: 2000 }, { ...regulation, banned: ['OP92-034'] })).toEqual([]);
    expect(codes(1, { query: 'op92-034' }, { ...regulation, pairs: [['OP92-034', 'OP92-001']] })).toEqual([]);
  });
  it('conta curva, counter, tipos e triggers', () => {
    const s = deckStats(of(1, [[10, 4], [32, 3], [33, 1], [34, 2], [35, 4]]), ix);
    expect(s.curve).toEqual([4, 1, 7, 0, 0, 0, 0, 0, 0, 0, 2]);
    expect(s.counters).toEqual({ none: 4, k1: 4, k2: 2, events: 3 });
    expect(s.types).toEqual({ Character: 10, Event: 3, Stage: 1 });
    expect(s.triggers).toBe(3);
    expect(s.averageCost).toBeCloseTo((8 + 6 + 1 + 24) / 14);
  });
});

describe('o que falta', () => {
  const pricing = pricingFor({ ...samplePrices, values: { 'OP92-010': { normal: 3 }, 'arte-2': { normal: 1 }, 'OP92-001': { normal: 2 } } }, new Map(), 5, 'BRL');
  it('soma variantes, conta o Leader e usa a mais barata', () => {
    const owned = groupOwned([newItem(ix.byId.get('arte-2')!, { quantity: 1 })]);
    const by = ownedPerCode(ix, owned);
    expect(by.get('OP92-010')).toBe(1);
    const c = deckCoverage(of(1, [[10, 4], [11, 2]]), ix, by, pricing);
    expect([c.need, c.have, c.cost, c.unpriced]).toEqual([7, 1, 2 * 5 + 3 * 5, 2]);
    expect(c.missing.map((m) => [m.code, m.missing, m.cheapest!.printing.id])).toEqual([['OP92-001', 1, 'OP92-001'], ['OP92-010', 3, 'arte-2'], ['OP92-011', 2, 'OP92-011']]);
  });
  it('sobras não contam a mais', () => {
    const by = new Map([['OP92-001', 1], ['OP92-010', 9]]);
    expect(deckCoverage(of(1, [[10, 4]]), ix, by, pricing)).toMatchObject({ need: 5, have: 5, missing: [], cost: 0 });
  });
});

describe('lista em texto', () => {
  it('exporta no formato do OPTCGSim e lê de volta', () => {
    const d = of(1, [[32, 2], [11, 4], [35, 1]]);
    expect(deckText(d, ix)).toBe('1xOP92-001\n1xOP92-035\n4xOP92-011\n2xOP92-032');
    const p = parseDeck(deckText(d, ix), ix);
    expect(p).toMatchObject({ leader: d.leader, ignored: [], problems: [] });
    expect(new Map(p.cards.map((c) => [c.code, c.quantity]))).toEqual(new Map(d.cards.map((c) => [c.code, c.quantity])));
  });
  it('aceita outros formatos comuns, com títulos e nomes com vírgula', () => {
    const p = parseDeck('Leader\n1 OP92-001 Fictícia 1\n\nCharacters (7)\n4x Fictícia, a 2ª (OP92-010)\nOP92-011 x2\r\nop92-012_p1\n1xOP92-010', ix);
    expect(p.leader?.code).toBe('OP92-001');
    expect(p.cards.map((c) => [c.code, c.quantity])).toEqual([['OP92-010', 5], ['OP92-011', 2], ['OP92-012', 1]]);
    expect(p.ignored).toEqual(['Leader', 'Characters (7)']);
  });
  it('aceita lista entre colchetes com um código por cópia', () => {
    expect(parseDeck('["OP92-001","OP92-010","OP92-010"]', ix)).toMatchObject({ leader: { code: 'OP92-001' }, cards: [{ code: 'OP92-010', quantity: 2 }], ignored: [] });
  });
  it('explica o que ficou de fora', () => {
    expect(parseDeck('1xOP92-001\n1xOP92-002\n4xOP99-001\n0xOP92-010\n60xOP92-011', ix).problems.map((x) => x.reason)).toEqual([
      'O deck já tem um Leader', 'Código não existe no catálogo', expect.stringMatching(/Quantidade/), 'Mais de 50 cópias']);
  });
  it('o cadastro em lote também lê a quantidade colada no código', () => {
    expect(parseBulk('4xOP92-010, 2XST91-001').map((l) => [l.code, l.quantity])).toEqual([['OP92-010', 4], ['ST91-001', 2]]);
  });
});

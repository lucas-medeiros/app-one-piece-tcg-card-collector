/** AMOSTRA FICTÍCIA. Cartas, códigos e preços inventados para testes e desenvolvimento sem internet. Não existem no jogo. */
import type { Card, Catalog, FxRate, PriceFile, PriceHistory, Printing } from '../domain/types';

const card = (code: string, name: string, over: Partial<Card> = {}): Card => ({
  code, numbered: true, name, type: 'Character', colors: ['Red'], cost: 3, life: null, power: 4000, counter: 1000,
  attributes: ['Slash'], traits: ['Tripulação Fictícia'], text: '', keywords: [], ...over,
});
const printing = (id: string, cardCode: string, setId: string, over: Partial<Printing> = {}): Printing => ({
  id, cardCode, setId, kind: 'base', label: '', rarity: 'C', finishes: ['normal'], imageId: null, externalIds: {}, ...over,
});

export const sampleCatalog: Catalog = {
  schema: 1,
  images: { small: '{id}', medium: '{id}', large: '{id}' },
  sets: [
    { id: 'x:1', code: 'OP91', name: 'Set Fictício Um', kind: 'booster', releaseDate: '2099-01-01', language: 'EN', ownPrefixes: ['OP91'] },
    { id: 'x:2', code: 'ST91', name: 'Deck Fictício', kind: 'starter', releaseDate: '2099-02-01', language: 'EN', ownPrefixes: [] },
  ],
  cards: [
    card('OP91-001', 'Capitã Fictícia', { type: 'Leader', cost: null, life: 5, power: 5000, counter: null }),
    card('OP91-002', 'Marujo.F.Ictício', { keywords: ['Blocker'], text: '[Blocker]' }),
    card('OP91-003', 'Golpe Inventado', { type: 'Event', colors: ['Blue', 'Red'], power: null, counter: null, attributes: [], keywords: ['Counter'], text: '[Counter] Texto de exemplo.' }),
    card('ST91-001', 'Imediato de Teste', { colors: ['Blue'], cost: 0, counter: null }),
    card('DON-9', 'DON!!', { numbered: false, type: 'DON!!', colors: [], cost: null, power: null, counter: null, attributes: [], traits: [] }),
  ],
  printings: [
    printing('x:101', 'OP91-001', 'x:1', { rarity: 'L' }),
    printing('x:102', 'OP91-001', 'x:1', { rarity: 'L', kind: 'parallel', label: 'Alternate Art', finishes: ['foil'] }),
    printing('x:103', 'OP91-002', 'x:1', { finishes: ['normal', 'foil'] }),
    printing('x:104', 'OP91-003', 'x:1', { rarity: 'R' }),
    printing('x:105', 'ST91-001', 'x:1', { rarity: 'SR', kind: 'sp', label: 'SP', finishes: ['foil'] }),
    printing('x:106', 'DON-9', 'x:1', { rarity: 'DON!!', label: 'Fictício' }),
    printing('x:201', 'ST91-001', 'x:2'),
    printing('x:202', 'OP91-002', 'x:2', { kind: 'reprint', label: 'Reprint' }),
  ],
  sealed: [{ id: 'x:301', name: 'Caixa Fictícia de Boosters', setId: 'x:1', kind: 'box', imageId: null }],
};

export const samplePrices: PriceFile = {
  schema: 1, source: 'Preços fictícios', updatedAt: '2099-01-01T00:00:00Z', currency: 'USD',
  values: { 'x:101': { normal: 1 }, 'x:102': { foil: 20 }, 'x:103': { normal: 0.5, foil: 2 }, 'x:201': { normal: 0.1 }, 'x:301': { normal: 100 } },
};

export const sampleHistory: PriceHistory = {
  schema: 1, dates: ['2098-12-02', '2098-12-25', '2098-12-31'], usdBrl: [4, 5, null],
  values: { 'x:101': [0.5, 0.8, 1], 'x:102': [null, 30, 25], 'x:103': [0.5, 0.5, 0.5], 'x:103|foil': [1, null, 2], 'x:301': [90, 95, 100] },
};

export const sampleFx: FxRate = { usdBrl: 5, date: '2098-12-31', source: 'Câmbio fictício' };

import { describe, expect, it } from 'vitest';
import { indexCatalog } from '../domain/catalogIndex';
import { newItem } from '../domain/collection';
import { fromCsv, parseCsv, toCsv } from '../domain/csv';
import { createBackup, parseBackup } from '../domain/backup';
import { newBinder } from '../domain/binder';
import { newDeck } from '../domain/deck';
import { DEFAULT_SETTINGS, type UserData } from '../domain/types';
import { sampleCatalog } from './sample';

const ix = indexCatalog(sampleCatalog);
const NOW = '2099-03-01T12:00:00.000Z';
const items = [
  newItem(ix.byId.get('x:102')!, {
    quantity: 2, valueBrl: 900.25, language: 'JP', finish: 'foil', condition: 'LP', grading: { company: 'BGS', grade: 9.5 }, pricePaid: 1234.5, currency: 'USD',
    acquiredAt: '2099-02-28', location: 'Pasta "A"; página 3', note: 'linha 1\nlinha 2, fim',
  }, NOW, 'lote-1'),
  newItem(ix.byId.get('x:103')!, {}, NOW, 'lote-2'),
];

describe('CSV', () => {
  it('ida e volta preserva tudo', () => {
    const r = fromCsv(toCsv(items), ix, NOW);
    expect(r).toEqual({ items, errors: [], guessed: [] });
  });
  it('usa BOM, ponto e vírgula e vírgula decimal', () => {
    expect(toCsv(items).startsWith('\uFEFFid_lote;')).toBe(true);
    expect(toCsv(items)).toContain(';1234,5;');
  });
  it('aceita planilha simples separada por vírgula', () => {
    const r = fromCsv('Código,Quantidade,Data,Preço pago\nop91-001,3,28/02/2099,"10,50"\nST91-001,,,\n', ix, NOW);
    expect(r.errors).toEqual([]);
    expect(r.items.map((i) => [i.printingId, i.quantity, i.acquiredAt, i.pricePaid])).toEqual([['x:101', 3, '2099-02-28', 10.5], ['x:201', 1, null, null]]);
    expect(r.guessed.map((g) => g.code)).toEqual(['OP91-001', 'ST91-001']);
  });
  it('acha a variante pelo nome', () => {
    expect(fromCsv('codigo;variante\nOP91-001;alternate art', ix).items[0]!.printingId).toBe('x:102');
  });
  it('aponta a linha de cada erro e aproveita o resto', () => {
    const r = fromCsv('codigo;quantidade;condicao;data;variante\nOP91-001;0;;;\nOP91-001;1;XX;;\nOP91-001;1;;30/02/2099;\nOP99-999;1;;;\nOP91-001;1;;;Dourada\nOP91-002;1;nm;;', ix);
    expect(r.errors.map((e) => e.line)).toEqual([2, 3, 4, 5, 6]);
    expect(r.items).toHaveLength(1);
  });
  it('mantém itens cuja impressão saiu do catálogo', () => {
    const r = fromCsv('id_impressao;codigo;nome;set\nx:999;OP91-050;Carta Sumida;OP91', ix);
    expect(r.items[0]).toMatchObject({ printingId: 'x:999', snapshot: { code: 'OP91-050', name: 'Carta Sumida' } });
  });
  it('exige a coluna de código e lê aspas', () => {
    expect(() => fromCsv('nome\nx', ix)).toThrow(/codigo/);
    expect(parseCsv('a;b\r\n"x;""y""";z')).toEqual([['a', 'b'], ['x;"y"', 'z']]);
  });
});

describe('backup JSON', () => {
  const settings = { ...DEFAULT_SETTINGS, usdBrl: 5.4 };
  const data: UserData = {
    items,
    sealed: [{ id: 's1', productId: 'x:301', snapshot: { name: 'Caixa Fictícia', setCode: 'OP91' }, quantity: 2, pricePaid: 700, currency: 'BRL', acquiredAt: '2099-01-05', location: 'Armário', note: '', createdAt: NOW, updatedAt: NOW }],
    wishlist: [{ printingId: 'x:104', snapshot: { code: 'OP91-003', name: 'Golpe Inventado', label: '', setCode: 'OP91' }, priority: 1, targetPrice: 12.5, currency: 'BRL', note: '', createdAt: NOW }],
    binders: [{ ...newBinder('Pasta', 4, NOW, 'b1'), slots: [{ printingId: 'x:101', code: 'OP91-001', name: 'Capitã Fictícia' }, ...Array<null>(11).fill(null)] }],
    decks: [newDeck('Deck fictício', 'extra', { leader: { code: 'OP91-001', name: 'Capitã Fictícia' }, cards: [{ code: 'OP91-002', name: 'Marujo.F.Ictício', quantity: 4 }] }, NOW, 'd1')],
    matches: [{ id: 'm1', deckId: 'd1', deck: { name: 'Deck fictício', leader: { code: 'OP91-001', name: 'Capitã Fictícia' } }, opponent: null, result: 'win', first: true, date: '2099-01-01', note: 'final', createdAt: NOW }],
    sales: [{ id: 'v1', kind: 'card', lot: { ...items[0]!, quantity: 1 }, price: 20, currency: 'BRL', fees: 2.5, date: '2099-01-02', note: '', usdBrl: 5, createdAt: NOW, updatedAt: NOW }],
    openings: [{ id: 'o1', productId: 'x:301', snapshot: { name: 'Caixa', setCode: 'OP91' }, quantity: 1, pricePaid: 90, currency: 'BRL', date: '2099-01-02', note: '', usdBrl: 5, collect: true, sealed: null, cards: [{ printingId: 'x:101', finish: null, snapshot: { code: 'OP91-001', name: 'Capitã Fictícia', label: '', setCode: 'OP91' }, quantity: 3, usd: 1.5, split: { paid: 30, quantity: 3, lots: ['a'] } }], createdAt: NOW, updatedAt: NOW }],
    manual: [{ id: 'x:101', brl: 30, updatedAt: NOW }],
    days: [{ date: '2099-02-28', brl: 100, usd: 20, costBrl: 50, costUsd: 10, copies: 3 }],
  };
  const json = JSON.stringify(createBackup(data, settings, NOW));
  it('ida e volta preserva tudo', () => {
    expect(parseBackup(json)).toEqual({ exportedAt: NOW, settings, data });
  });
  it('lê backup da Fase 1 sem inventar listas vazias', () => {
    const old = JSON.stringify({ app: 'conves', format: 1, exportedAt: NOW, settings, items: items.map((i) => ({ ...i, valueBrl: undefined })) });
    expect(parseBackup(old).data).toEqual({ items: items.map((i) => ({ ...i, valueBrl: null })) });
  });
  it('lê abertura do formato 6, sem divisão de preço', () => {
    const openings = data.openings.map((o) => ({ ...o, cards: o.cards.map((c) => ({ ...c, split: undefined })) }));
    expect(parseBackup(JSON.stringify({ ...createBackup(data, settings, NOW), format: 6, openings })).data.openings![0]!.cards[0]!.split).toBeNull();
  });
  it('lê backup do formato 5 sem mexer nas aberturas', () => {
    const { openings: _, ...before } = data;
    expect(parseBackup(JSON.stringify({ ...createBackup(data, settings, NOW), format: 5, openings: undefined })).data).toEqual(before);
  });
  it('lê backup do formato 4 sem mexer nas vendas', () => {
    const { sales: _, openings: __, ...before } = data;
    expect(parseBackup(JSON.stringify({ ...createBackup(data, settings, NOW), format: 4, sales: undefined, openings: undefined })).data).toEqual(before);
  });
  it('lê backup da Fase 3 sem mexer nas partidas', () => {
    const { matches: _, sales: __, openings: ___, ...before } = data;
    expect(parseBackup(JSON.stringify({ ...createBackup(data, settings, NOW), format: 3, matches: undefined, sales: undefined, openings: undefined })).data).toEqual(before);
  });
  it('lê backup da Fase 2 sem mexer nos decks', () => {
    const { decks: _, matches: __, sales: ___, openings: ____, ...before } = data;
    expect(parseBackup(JSON.stringify({ ...createBackup(data, settings, NOW), format: 2, decks: undefined, matches: undefined, sales: undefined, openings: undefined })).data).toEqual(before);
  });
  it.each([
    ['selados', '"productId":"x:301"', '"productId":""'], ['desejos', '"priority":1', '"priority":9'], ['pastas', '"cols":4', '"cols":5'], ['decks', '"format":"extra"', '"format":"livre"'], ['partidas', '"result":"win"', '"result":"talvez"'], ['vendas', '"fees":2.5', '"fees":-1'], ['aberturas', '"usd":1.5', '"usd":"x"'],
    ['preços informados', '"brl":30', '"brl":-30'], ['retratos diários', '"date":"2099-02-28"', '"date":"2099-02-30"'],
  ])('recusa %s corrompidos', (what, from, to) => {
    const bad = json.replace(from, to);
    expect(bad).not.toBe(json);
    expect(() => parseBackup(bad)).toThrow(new RegExp(what));
  });
  it('recusa arquivos inválidos, de outro app ou de versão futura', () => {
    expect(() => parseBackup('{')).toThrow(/JSON/);
    expect(() => parseBackup('{"app":"outro"}')).toThrow(/não é um backup/);
    expect(() => parseBackup(json.replace('"format":7', '"format":8'))).toThrow(/mais nova/);
  });
  it('recusa o arquivo inteiro quando um item está corrompido ou repetido', () => {
    expect(() => parseBackup(json.replace('"quantity":2', '"quantity":-2'))).toThrow(/Item 1.*quantidade/);
    expect(() => parseBackup(json.replace('lote-2', 'lote-1'))).toThrow(/repetido/);
  });
});

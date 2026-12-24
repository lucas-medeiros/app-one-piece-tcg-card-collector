import { describe, expect, it } from 'vitest';
import { defaultPrinting, indexCatalog } from '../domain/catalogIndex';
import { basicProgress, masterProgress, missingText } from '../domain/progress';
import { groupOwned, isPlain, newItem, spareCopies } from '../domain/collection';
import { parseBulk } from '../domain/bulk';
import { applyFilters, NO_FILTERS, type Filters } from '../domain/filters';
import { formatAxis, parseDecimal, priceOf } from '../domain/money';
import { parseCode } from '../domain/text';
import { sampleCatalog, samplePrices } from './sample';

const ix = indexCatalog(sampleCatalog);
const op = ix.setById.get('x:1')!, st = ix.setById.get('x:2')!;
const inOp = ix.bySet.get('x:1')!, inSt = ix.bySet.get('x:2')!;
const entry = (id: string) => ix.byId.get(id)!;

describe('progresso', () => {
  it('básico conta um por código do próprio set, sem SP de outro set nem DON!!', () => {
    const p = basicProgress(op, inOp, new Set());
    expect([p.have, p.total]).toEqual([0, 3]);
    expect(p.missing.map((e) => e.card.code)).toEqual(['OP91-001', 'OP91-002', 'OP91-003']);
  });
  it('qualquer variante do set completa o código, sem contar duas vezes', () => {
    expect(basicProgress(op, inOp, new Set(['x:102'])).have).toBe(1);
    expect(basicProgress(op, inOp, new Set(['x:101', 'x:102'])).have).toBe(1);
  });
  it('a impressão de outro set não completa este', () => {
    expect(basicProgress(op, inOp, new Set(['x:202'])).have).toBe(0);
  });
  it('em decks as reimpressões contam no básico', () => {
    expect(basicProgress(st, inSt, new Set(['x:202']))).toMatchObject({ have: 1, total: 2 });
  });
  it('master conta todas as impressões', () => {
    expect(masterProgress(inOp, new Set(['x:101', 'x:106']))).toMatchObject({ have: 2, total: 6 });
  });
  it('gera a lista do que falta', () => {
    expect(missingText(op, basicProgress(op, inOp, new Set(['x:101', 'x:104'])), 'basic'))
      .toBe('OP91 Set Fictício Um: set básico\nFaltam 1 de 3\n\nOP91-002 Marujo.F.Ictício');
    expect(missingText(op, masterProgress(inOp, new Set(['x:101'])), 'master')).toContain('OP91-001 Capitã Fictícia (Alternate Art)');
    expect(missingText(op, basicProgress(op, inOp, new Set(['x:101', 'x:103', 'x:104'])), 'basic')).toContain('Completo (3 de 3)');
    expect(missingText(op, basicProgress(op, [], new Set()), 'basic')).toContain('Nenhuma carta');
  });
});

it('sets não lançados vão para o fim', () => {
  expect(ix.sets.map((s) => s.id)).toEqual(['x:2', 'x:1']);
  const mid = indexCatalog(sampleCatalog, '2099-01-15');
  expect(mid.sets.map((s) => s.id)).toEqual(['x:1', 'x:2']);
  expect([...mid.upcoming]).toEqual(['x:2']);
  expect(mid.entries.at(-1)!.set.id).toBe('x:2');
});

describe('coleção', () => {
  it('agrupa lotes e separa graduadas', () => {
    const o = groupOwned([newItem(entry('x:101'), { quantity: 3 }), newItem(entry('x:101'), { grading: { company: 'PSA', grade: 10 } })]).get('x:101')!;
    expect(o).toMatchObject({ total: 4, ungraded: 3 });
    expect(spareCopies(o, 1)).toBe(3); // a graduada já é a cópia guardada
    expect(spareCopies(o, 4)).toBe(0);
    expect(spareCopies(o, 0)).toBe(3);
    expect(spareCopies(undefined, 1)).toBe(0);
  });
  it('reconhece lote simples', () => {
    expect(isPlain(newItem(entry('x:101')))).toBe(true);
    expect(isPlain(newItem(entry('x:101'), { note: 'autografada' }))).toBe(false);
    expect(isPlain(newItem(entry('x:101'), { condition: 'LP' }))).toBe(false);
  });
  it('escolhe a versão comum do set de origem', () => {
    expect(defaultPrinting(ix.byCode.get('OP91-002')!)!.printing.id).toBe('x:103');
    expect(defaultPrinting(ix.byCode.get('ST91-001')!)!.printing.id).toBe('x:201');
  });
});

describe('cadastro em lote', () => {
  it.each([
    ['OP01-001 x3', 'OP01-001', 3], ['3x OP01-001', 'OP01-001', 3], ['3 op01-001', 'OP01-001', 3], ['OP01-001 4', 'OP01-001', 4],
    ['OP01-001', 'OP01-001', 1], ['op01001 x2', 'OP01-001', 2], ['P-084 x2', 'P-084', 2], ['prb02 006', 'PRB02-006', 1], ['OP01-001 Zoro x2', 'OP01-001', 2],
  ])('%s', (raw, code, quantity) => expect(parseBulk(raw)).toEqual([{ raw, code, quantity, error: null }]));
  it('separa por linha, vírgula e ponto e vírgula, e aponta erros', () => {
    const r = parseBulk('OP01-001 x2, ST01-002;\n\nabacaxi\nOP01-003 x0');
    expect(r.map((l) => [l.code, l.quantity, !!l.error])).toEqual([['OP01-001', 2, false], ['ST01-002', 1, false], [null, 0, true], ['OP01-003', 0, true]]);
  });
  it('não confunde código com texto parecido', () => {
    expect(parseCode('OP1-001')).toBeNull();
    expect(parseCode('OP01-0011')).toBeNull();
  });
});

describe('filtros', () => {
  const ids = (f: Partial<Filters>, owned = new Set<string>()) => applyFilters(ix.entries, { ...NO_FILTERS, ...f }, owned).map((e) => e.printing.id).sort();
  it('busca sem depender de acento, pontuação ou hífen', () => {
    expect(ids({ query: 'capita ficticia' })).toEqual(['x:101', 'x:102']);
    expect(ids({ query: 'marujo f ic' })).toEqual(['x:103', 'x:202']);
    expect(ids({ query: 'op91002' })).toEqual(['x:103', 'x:202']);
    expect(ids({ query: 'OP91-00' })).toHaveLength(5);
  });
  it('soma dentro do filtro e cruza entre filtros', () => {
    expect(ids({ colors: ['Blue'] })).toEqual(['x:104', 'x:105', 'x:201']);
    expect(ids({ colors: ['Blue'], types: ['Event'] })).toEqual(['x:104']);
    expect(ids({ keywords: ['Blocker', 'Counter'] })).toEqual([]);
    expect(ids({ costs: [0] })).toEqual(['x:105', 'x:201']);
    expect(ids({ counters: [0] })).toEqual(['x:105', 'x:201']); // só personagens; líder e evento não têm counter
  });
  it('tenho / não tenho', () => {
    expect(ids({ owned: 'have' }, new Set(['x:101']))).toEqual(['x:101']);
    expect(ids({ owned: 'missing' }, new Set(['x:101']))).toHaveLength(7);
  });
});

describe('valores', () => {
  it('usa o preço do acabamento e recorre ao disponível', () => {
    expect(priceOf(samplePrices, 'x:103', 'foil')).toBe(2);
    expect(priceOf(samplePrices, 'x:103')).toBe(0.5);
    expect(priceOf(samplePrices, 'x:102')).toBe(20);
    expect(priceOf(samplePrices, 'x:104')).toBeNull();
  });
  it('rótulos de eixo nunca se repetem', () => {
    const f = (t: number[]) => formatAxis(t, 'BRL').map((x) => x.replace(/\s/g, ' '));
    expect(f([11500, 12000, 12500])).toEqual(['R$ 11,5 mil', 'R$ 12 mil', 'R$ 12,5 mil']);
    expect(f([12000, 12250, 12500])).toEqual(['R$ 12 mil', 'R$ 12,25 mil', 'R$ 12,5 mil']);
    expect(f([0, 20, 40])).toEqual(['R$ 0', 'R$ 20', 'R$ 40']);
    expect(f([0, 0.5, 1])).toEqual(['R$ 0,00', 'R$ 0,50', 'R$ 1,00']);
  });
  it.each([['1.234,56', 1234.56], ['12,5', 12.5], ['12.50', 12.5], ['1.234', 1234], ['R$ 10', 10], ['abc', null], ['-3', null], ['', null]])('decimal %s', (s, n) => expect(parseDecimal(s)).toBe(n));
});

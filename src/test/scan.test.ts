import { describe, expect, it } from 'vitest';
import { addRead, choose, parseQueue, settle, step, undoRead, waiting, type ScanRow } from '../domain/scanQueue';
import { CAP, findCodeLines, type Gray } from '../scan/codeLine';
import { CARD_RATIO, guideIn, photoGuesses, toVideo } from '../scan/framing';
import { readCodes, Votes } from '../scan/readCode';

const known = new Set(['OP01-001', 'OP05-061', 'OP07-109', 'ST18-005', 'EB05-028', 'PRB01-001', 'P-069', 'OP06-080', 'OP06-081']);
const read = (t: string) => readCodes(t, (c) => known.has(c));

describe('texto do OCR para código', () => {
  it('ignora o selo de raridade e o número do bloco, colados no código', () => {
    expect(read('OP01-0011')).toEqual(['OP01-001']);
    expect(read('E OP05-061E3\n')).toEqual(['OP05-061']);
    expect(read('PRB01-001 3')).toEqual(['PRB01-001']);
  });
  it('desfaz trocas entre letra e número e o zero dobrado', () => {
    expect(read('0P01-OO1')).toEqual(['OP01-001']);
    expect(read('OPO05-061')).toEqual(['OP05-061']);
    expect(read('OP0O7-109E')).toEqual(['OP07-109']);
    expect(read('5T18-005')).toEqual(['ST18-005']);
    expect(read('E805-028')).toEqual(['EB05-028']);
    expect(read('ST-18-005')).toEqual(['ST18-005']);
  });
  it('lê promos sem confundir com o fim de outro código', () => {
    expect(read('P-06913 0')).toEqual(['P-069']);
    expect(read('OP-069')).toEqual([]);
  });
  it('descarta código que não existe', () => expect(read('OP99-001')).toEqual([]));
});

describe('concordância entre quadros', () => {
  const run = (v: Votes, frames: (string | null)[]) => frames.map((f) => v.push(f ? [f] : []));
  it('só aceita depois de dois quadros iguais, e uma vez só', () =>
    expect(run(new Votes(), ['OP01-001', null, 'OP01-001', 'OP01-001', 'OP01-001'])).toEqual([null, null, 'OP01-001', null, null]));
  it('promo pede três quadros', () => expect(run(new Votes(), ['P-069', 'P-069', 'P-069'])).toEqual([null, null, 'P-069']));
  it('não decide com leituras divididas', () => expect(run(new Votes(), ['OP06-080', 'OP06-081', 'OP06-080', 'OP06-081']).every((x) => x === null)).toBe(true));
  it('um erro isolado não troca a carta que está na moldura', () => {
    const v = new Votes();
    run(v, ['OP06-080', 'OP06-080']);
    expect(run(v, ['OP06-081', 'OP06-080', 'OP06-080', 'OP06-081', 'OP06-080']).every((x) => x === null)).toBe(true);
  });
  it('aceita a próxima carta sem intervalo, e a mesma só depois de sair da moldura', () => {
    const v = new Votes();
    run(v, ['OP01-001', 'OP01-001']);
    expect(run(v, ['OP05-061', 'OP05-061', 'OP05-061'])).toEqual([null, null, 'OP05-061']);
    expect(run(v, [...Array<null>(8).fill(null), 'OP05-061', 'OP05-061']).at(-1)).toBe('OP05-061');
  });
});

describe('linha do código na imagem', () => {
  // Letras fictícias de blocos, só com a proporção certa: o teste é da busca, não do OCR.
  const FONT: Record<string, string[]> = { O: ['111', '101', '101', '101', '111'], P: ['111', '101', '111', '100', '100'], '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '-': ['000', '000', '111', '000', '000'] };
  const draw = (text: string, paper: number, ink: number, tilt = 0): Gray => {
    const width = 900, height = 420, data = new Float32Array(width * height).fill(paper), px = CAP / 5;
    [...text].forEach((c, n) => FONT[c]!.forEach((row, r) => [...row].forEach((on, k) => {
      if (on === '0') return;
      for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const X = Math.round(200 + n * 24 + k * px + x); data[Math.round(200 + r * px + y + tilt * (X - 300)) * width + X] = ink; }
    })));
    return { data, width, height };
  };
  it.each([['clara em fundo escuro', 40, 230], ['escura em fundo claro', 210, 30]])('acha letra %s', (_, paper, ink) => {
    const [line] = findCodeLines(draw('OP01-001', paper, ink));
    expect(line!.width).toBeGreaterThan(7 * 24);
    expect(line!.width).toBeLessThan(8 * 24 + 60);
    expect(line!.data.some((v) => v < 60)).toBe(true);
  });
  it('acha a linha com a carta torta', () => expect(findCodeLines(draw('OP01-001', 40, 230, 0.05)).length).toBeGreaterThan(0));
  it('fundo liso não gera candidata', () => expect(findCodeLines(draw('', 128, 0))).toEqual([]));
});

describe('moldura', () => {
  const view = { width: 358, height: 358 }, video = { width: 1080, height: 1920 };
  it('leva a moldura da tela para o centro visível do vídeo', () => {
    const r = toVideo(guideIn(view), view, video, 1);
    expect(r.width).toBeCloseTo(1080 * 0.86);
    expect(r.x).toBeCloseTo((1080 - r.width) / 2);
    expect(r.y + r.width * CARD_RATIO).toBeCloseTo(960 + 0.42 * 1080);
  });
  it('zoom reduz o recorte sem sair do centro', () => {
    const a = toVideo(guideIn(view), view, video, 1), b = toVideo(guideIn(view), view, video, 2);
    expect(b.width).toBeCloseTo(a.width / 2);
    expect(b.x + b.width / 2).toBeCloseTo(540);
  });
  it('na foto, supõe a carta sempre dentro da imagem', () => {
    for (const p of [{ width: 3024, height: 4032 }, { width: 4032, height: 3024 }]) for (const g of photoGuesses(p)) {
      expect(g.x).toBeGreaterThanOrEqual(0);
      expect(g.y + g.width * CARD_RATIO).toBeLessThanOrEqual(p.height + 1e-6);
    }
  });
});

describe('fila de leituras', () => {
  const two = ['a', 'b'];
  it('soma cópias do mesmo código e traz para o topo', () => {
    const rows = [['X', 1], ['Y', 1], ['X', 2]].reduce((r, [c, n]) => addRead(r, c as string, n as number, two), [] as ScanRow[]);
    expect(rows.map((r) => [r.code, r.read])).toEqual([['X', 3], ['Y', 1]]);
  });
  it('código com uma impressão só dispensa a escolha', () => {
    const [r] = addRead(addRead([], 'X', 1, ['a']), 'X', 2, ['a']);
    expect(r).toEqual({ code: 'X', read: 3, picks: { a: 3 } });
    expect(waiting(r!)).toBe(0);
  });
  it('toque leva todas as cópias; engano se corrige com outro toque', () => {
    const r = choose({ code: 'X', read: 3, picks: {} }, 'a');
    expect(r.picks).toEqual({ a: 3 });
    expect(choose(r, 'b').picks).toEqual({ b: 3 });
  });
  it('divide cópias entre variantes', () => {
    let r = step(choose({ code: 'X', read: 3, picks: {} }, 'a'), 'a', -1);
    expect(waiting(r)).toBe(1);
    r = choose(r, 'b');
    expect(r.picks).toEqual({ a: 2, b: 1 });
    expect(choose(r, 'a')).toBe(r);
    expect(step(r, 'b', 1).read).toBe(4);
  });
  it('desfaz a leitura, começando pelo que não tem variante', () => {
    expect(undoRead([{ code: 'X', read: 2, picks: { a: 1 } }], 'X')).toEqual([{ code: 'X', read: 1, picks: { a: 1 } }]);
    expect(undoRead([{ code: 'X', read: 2, picks: { a: 2 } }], 'X')).toEqual([{ code: 'X', read: 1, picks: { a: 1 } }]);
    expect(undoRead([{ code: 'X', read: 1, picks: { a: 1 } }], 'X')).toEqual([]);
  });
  it('salva só o que tem variante e guarda o resto', () => {
    const { ready, rest } = settle([{ code: 'X', read: 3, picks: { a: 2 } }, { code: 'Y', read: 1, picks: {} }, { code: 'Z', read: 1, picks: { c: 1 } }]);
    expect(ready).toEqual([{ id: 'a', quantity: 2 }, { id: 'c', quantity: 1 }]);
    expect(rest).toEqual([{ code: 'X', read: 1, picks: {} }, { code: 'Y', read: 1, picks: {} }]);
  });
  it('recupera a fila guardada e ignora o que não vale mais', () => {
    const of = (c: string) => (c === 'X' ? two : []);
    const rows: ScanRow[] = [{ code: 'X', read: 2, picks: { a: 1 } }];
    expect(parseQueue(JSON.stringify(rows), of)).toEqual(rows);
    expect(parseQueue('[{"code":"X","read":1,"picks":{"sumiu":1}},{"code":"W","read":1},null,{"code":"X","read":-1}]', of)).toEqual([{ code: 'X', read: 1, picks: {} }]);
    expect(parseQueue('quebrado{', of)).toEqual([]);
    expect(parseQueue(null, of)).toEqual([]);
  });
});

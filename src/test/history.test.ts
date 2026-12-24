import { describe, expect, it } from 'vitest';
import { latestFx, parsePtax, rateOn } from '../../scripts/catalog/fx';
import { buildHistory, wantedDates } from '../../scripts/catalog/history';
import type { PriceFile } from '../domain/types';
import { sealedKind } from '../../scripts/catalog/tcgcsv';

const rates = parsePtax({ value: [{ cotacaoVenda: 5.2, dataHoraCotacao: '2099-01-05 13:05:00.123' }, { cotacaoVenda: 5.1, dataHoraCotacao: '2099-01-02 13:05:00.1' }, { cotacaoVenda: 0, dataHoraCotacao: '2099-01-06 13:00:00' }] });

describe('câmbio PTAX', () => {
  it('ordena, descarta linha inválida e usa o último dia útil', () => {
    expect(latestFx(rates)).toMatchObject({ usdBrl: 5.2, date: '2099-01-05' });
    expect([rateOn(rates, '2099-01-04'), rateOn(rates, '2099-01-05'), rateOn(rates, '2099-01-01'), rateOn(rates, '2099-02-01')]).toEqual([5.1, 5.2, null, null]);
    expect(latestFx([])).toBeUndefined();
    expect(() => parsePtax({ erro: 1 })).toThrow(/inesperada/);
  });
});

describe('histórico de preços', () => {
  it('escolhe datas passadas, sem repetir, com os três períodos', () => {
    const d = wantedDates('2026-12-23');
    expect(d).toEqual([...new Set(d)].sort());
    expect(d.every((x) => x < '2026-12-23')).toBe(true);
    for (const x of ['2026-12-22', '2026-12-16', '2026-11-23', '2026-09-24', '2026-12-20', '2026-01-01']) expect(d).toContain(x);
    expect(wantedDates('2026-12-20')).toContain('2026-12-13'); // num domingo, o ponto é o domingo anterior
  });
  it('compara sempre o mesmo acabamento e omite quem não tem passado', () => {
    const h = buildHistory(new Map<string, PriceFile['values']>([['2099-01-04', { a: { normal: 1, foil: 9 }, b: { foil: 3 }, c: { foil: 7 } }], ['2099-01-01', { a: { foil: 8 } }]]), { a: { normal: 2, foil: 10 }, b: { foil: 4 }, c: { normal: 1 }, d: { normal: 5 } }, rates);
    expect(h).toEqual({ schema: 1, dates: ['2099-01-01', '2099-01-04'], usdBrl: [null, 5.1], values: { a: [null, 1], 'a|foil': [8, 9], b: [null, 3] } });
  });
});

it.each([
  ['Romance Dawn - Booster Box Case (Wave 1 - Blue)', 'case'], ['Starter Deck 9: Yamato Display Case', 'case'], ['One Piece Card Game Illustration Box Vol. 7 Case', 'case'],
  ['Two Legends - Booster Box', 'box'], ['Extra Booster: East Blue Box', 'box'], ['Starter Deck 11: Uta Display', 'box'], ['Two Legends - Sleeved Booster Pack', 'pack'],
  ['Starter Deck EX: Gear 5 Bonus Pack', 'pack'], ['Starter Deck 8: Monkey.D.Luffy', 'deck'], ['Ultra Deck: The Three Captains', 'deck'], ['Double Pack Set Vol. 11', 'other'], ['One Piece Mini Case Set Vol. 3 -Shanks- (Sunohara Artwork)', 'other'],
] as const)('classifica selado: %s', (name, kind) => expect(sealedKind(name)).toBe(kind));

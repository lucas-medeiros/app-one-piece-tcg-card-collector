import { describe, expect, it } from 'vitest';
import { classify, keywordsOf, normalize, plainText, splitName, toSet, type Raw } from '../../scripts/catalog/tcgcsv';

describe('nomes da fonte', () => {
  it.each([
    ['Fulana', 'Fulana', ''],
    ['Fulana (OP91-120) (Alternate Art)', 'Fulana', 'Alternate Art'],
    ['Fulana (012) (Alternate Art)', 'Fulana', 'Alternate Art'],
    ['Fulana - OP91-013 (SP)', 'Fulana', 'SP'],
    ['Agente.3(Beltrano)', 'Agente.3(Beltrano)', ''],
    ['Fulana 7(Alternate Art)', 'Fulana 7', 'Alternate Art'],
    ['Fulana (Torneio 2099) [Winner]', 'Fulana', 'Torneio 2099 · Winner'],
    ['Fulana (Beltrano Deck) [ST-23]', 'Fulana', ''],
  ])('%s', (raw, name, label) => expect(splitName(raw)).toEqual({ name, label }));

  it('classifica variantes', () => {
    expect(classify('Parallel · Manga · Alternate Art', 'SEC', 'booster')).toBe('manga');
    expect(classify('SP', 'C', 'booster')).toBe('sp');
    expect(classify('Alternate Art', 'L', 'booster')).toBe('parallel');
    expect(classify('', 'C', 'promo')).toBe('promo');
    expect(classify('', 'C', 'booster')).toBe('base');
    expect(classify('', 'TR', 'booster')).toBe('treasure');
  });
});

it('reconhece o tipo do set e os prefixos do set básico', () => {
  const g = (abbreviation: string, name = 'X') => toSet({ groupId: 1, abbreviation, name, publishedOn: '2099-01-01T00:00:00' });
  expect(g('OP14-EB04', 'OP14-EB04: Nome')).toMatchObject({ code: 'OP14-EB04', name: 'Nome', kind: 'booster', ownPrefixes: ['OP14', 'EB04'] });
  expect(g('ST-01', 'ST-01: Starter Deck 1 Nome')).toMatchObject({ code: 'ST01', name: 'Nome', kind: 'starter', ownPrefixes: [] });
  expect(g('PRB02', 'PRB02: Premium Booster -Nome- Vol. 2').name).toBe('Nome Vol. 2');
  expect([g('OP02 PRE').kind, g('OP-PR').kind, g('PRB01').kind, g('EB05').kind, g('LT01').kind]).toEqual(['promo', 'promo', 'premium', 'extra', 'promo']);
});

it('limpa HTML e extrai keywords', () => {
  expect(plainText('<strong>[Rush]</strong> A &amp; B<br>\r\n[Activate:Main] <em>x</em>')).toBe('[Rush] A & B\n[Activate:Main] x');
  expect(keywordsOf('[Activate:Main] [DON!! x1] [Fulano]')).toEqual(['Activate: Main', 'DON!! x']);
});

it('normaliza produtos: separa selados, junta variantes e guarda preço por acabamento', () => {
  const p = (productId: number, name: string, ext: Record<string, string> = {}) =>
    ({ productId, groupId: 1, name, imageCount: productId === 3 ? 0 : 1, extendedData: Object.entries(ext).map(([name, value]) => ({ name, value })) });
  const raw: Raw = {
    updatedAt: '2099-01-01', groups: [{ groupId: 1, name: 'OP91: Um', abbreviation: 'OP91', publishedOn: '2099-01-01T00:00:00' }],
    products: [
      p(1, 'Fulana', { Number: 'OP91-001', Rarity: 'C', CardType: 'Character', Cost: '3', Power: '0', Counterplus: '7', Color: 'Red;Blue' }),
      p(2, 'Fulana (Alternate Art)', { Number: 'OP91-001', Rarity: 'C' }), p(3, 'DON!! Card (Fulana)', { Rarity: 'DON!!' }),
      p(4, 'Caixa de boosters'), p(5, 'Golpe', { Number: 'OP91-002', Rarity: 'C', CardType: 'Event', Power: '0' }),
    ],
    prices: [
      { productId: 1, subTypeName: 'Foil', marketPrice: 2 }, { productId: 1, subTypeName: 'Normal', marketPrice: 1 },
      { productId: 2, subTypeName: 'Foil', marketPrice: null }, { productId: 4, subTypeName: 'Normal', marketPrice: 99 },
    ],
  };
  const { catalog, prices } = normalize(raw);
  expect(catalog.printings.map((x) => [x.cardCode, x.kind, x.finishes, x.imageId])).toEqual([
    ['OP91-001', 'base', ['normal', 'foil'], '1'], ['OP91-001', 'parallel', ['foil'], '2'], ['DON-3', 'base', [], null], ['OP91-002', 'base', [], '5'],
  ]);
  expect(catalog.cards[0]).toMatchObject({ colors: ['Blue', 'Red'], power: 0, counter: null });
  expect(catalog.cards.find((c) => c.code === 'OP91-002')!.power).toBeNull();
  expect(catalog.sealed).toEqual([{ id: 'tcg:4', name: 'Caixa de boosters', setId: 'tcg:1', kind: 'other', imageId: '4' }]);
  expect(prices.values).toEqual({ 'tcg:1': { normal: 1, foil: 2 }, 'tcg:4': { normal: 99 } });
});

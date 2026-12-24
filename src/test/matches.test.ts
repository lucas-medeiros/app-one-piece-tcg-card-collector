import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { CollectionRepo } from '../data/collectionRepo';
import { CollectionDb } from '../data/db';
import { newDeck } from '../domain/deck';
import { byDeck, byOpponent, byRecent, byTurn, newMatch, rateText, recentOpponents, scoreOf, scoreText } from '../domain/matches';
import type { Match, MatchResult } from '../domain/types';

const deck = (id: string) => newDeck(`Deck ${id}`, 'extra', { leader: { code: 'OP91-001', name: 'Capitã Fictícia' } }, 'T', id);
let n = 0;
const m = (result: MatchResult, rival: string | null = null, first: boolean | null = null, date = '2099-01-01', d = 'a'): Match =>
  newMatch(deck(d), { result, first, date, note: '', opponent: rival ? { code: rival, name: `Leader ${rival}` } : null }, `T${String(++n).padStart(3, '0')}`, `m${n}`);

it('taxa de vitória conta empate como partida jogada', () => {
  const s = scoreOf([m('win'), m('win'), m('loss'), m('draw')]);
  expect(s).toEqual({ wins: 2, losses: 1, draws: 1, total: 4, rate: 50 });
  expect([scoreText(s), rateText(s)]).toEqual(['2 vitórias, 1 derrota, 1 empate', '50%']);
});
it('sem partidas não há taxa', () => expect([scoreOf([]).rate, rateText(scoreOf([]))]).toEqual([null, '']));
it('separa quem começou e ignora o que não foi anotado', () => {
  const t = byTurn([m('win', null, true), m('loss', null, true), m('loss', null, false), m('win')]);
  expect([t.first.rate, t.second.rate, t.first.total + t.second.total]).toEqual([50, 0, 3]);
});
it('agrupa por Leader enfrentado e por deck, do mais jogado ao menos', () => {
  const all = [m('win', 'X'), m('loss', 'Y'), m('win', 'Y'), m('win', null, null, '2099-01-02', 'b')];
  expect(byOpponent(all).map((g) => [g.key, g.score.total, g.score.rate])).toEqual([['Y', 2, 50], ['X', 1, 100]]);
  expect(byDeck(all).map((g) => [g.of.name, g.score.total])).toEqual([['Deck a', 3], ['Deck b', 1]]);
});
it('ordena por data e, no mesmo dia, pela última registrada', () => {
  const [a, b, c] = [m('win', 'X'), m('win', 'Y'), m('win', 'X', null, '2098-01-01')];
  expect(byRecent([a, c, b]).map((x) => x.id)).toEqual([b.id, a.id, c.id]);
  expect(recentOpponents([a, c, b], 5).map((o) => o.code)).toEqual(['Y', 'X']);
});
it('excluir o deck mantém as partidas', async () => {
  const repo = new CollectionRepo(new CollectionDb('partidas'));
  await repo.saveDeck(deck('a'));
  const match = m('win', 'X');
  await repo.saveMatch(match);
  await repo.removeDeck('a');
  expect(await repo.matches()).toMatchObject([match]);
  await repo.saveMatch({ ...match, result: 'loss' });
  expect((await repo.matches()).map((x) => x.result)).toEqual(['loss']);
  await repo.removeMatch(match.id);
  expect(await repo.matches()).toEqual([]);
});

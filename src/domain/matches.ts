import type { Deck, Match, MatchResult } from './types';

export const RESULT: Record<MatchResult, string> = { win: 'Vitória', loss: 'Derrota', draw: 'Empate' };

export const newMatch = (deck: Deck, details: Pick<Match, 'result' | 'first' | 'opponent' | 'date' | 'note'>, now = new Date().toISOString(), id: string = crypto.randomUUID()): Match =>
  ({ id, deckId: deck.id, deck: { name: deck.name, leader: deck.leader }, ...details, createdAt: now });

export interface Score { wins: number; losses: number; draws: number; total: number; /** Vitórias sobre todas as partidas, de 0 a 100. null sem partidas. */ rate: number | null }

export function scoreOf(matches: Match[]): Score {
  const n = (r: MatchResult) => matches.filter((m) => m.result === r).length;
  const wins = n('win'), total = matches.length;
  return { wins, losses: n('loss'), draws: n('draw'), total, rate: total ? (wins / total) * 100 : null };
}

/** Mais recente primeiro; no mesmo dia, a última registrada. */
export const byRecent = (matches: Match[]) => matches.toSorted((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

export interface Group<T> { key: string; of: T; score: Score }
const group = <T,>(matches: Match[], key: (m: Match) => string, of: (m: Match) => T): Group<T>[] =>
  [...Map.groupBy(byRecent(matches), key)].map(([k, list]) => ({ key: k, of: of(list[0]!), score: scoreOf(list) })).sort((a, b) => b.score.total - a.score.total);

/** Contra cada Leader, do mais enfrentado ao menos. Partidas sem adversário anotado ficam de fora. */
export const byOpponent = (matches: Match[]) => group(matches.filter((m) => m.opponent), (m) => m.opponent!.code, (m) => m.opponent!);

/** Por deck. O nome é o que o deck tinha na última partida, e por isso decks excluídos continuam na lista. */
export const byDeck = (matches: Match[]) => group(matches, (m) => m.deckId, (m) => m.deck);

export const byTurn = (matches: Match[]) => ({ first: scoreOf(matches.filter((m) => m.first === true)), second: scoreOf(matches.filter((m) => m.first === false)) });

/** Leaders enfrentados há pouco, para escolher com um toque. */
export function recentOpponents(matches: Match[], limit: number): NonNullable<Match['opponent']>[] {
  const seen = new Map<string, NonNullable<Match['opponent']>>();
  for (const m of byRecent(matches)) if (m.opponent && !seen.has(m.opponent.code)) seen.set(m.opponent.code, m.opponent);
  return [...seen.values()].slice(0, limit);
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
export const scoreText = (s: Score) => [count(s.wins, 'vitória', 'vitórias'), count(s.losses, 'derrota', 'derrotas'), s.draws > 0 && count(s.draws, 'empate', 'empates')].filter(Boolean).join(', ');
export const rateText = (s: Score) => (s.rate === null ? '' : `${Math.round(s.rate)}%`);

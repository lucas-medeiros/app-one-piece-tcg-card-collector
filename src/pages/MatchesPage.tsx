import { Link, useNavigate } from 'react-router';
import { byDeck, rateText, scoreOf, scoreText } from '../domain/matches';
import { useApp } from '../data/store';
import { Empty } from '../ui/bits';
import { Icon } from '../ui/Icon';
import { plural } from '../ui/labels';
import { MatchList, ScoreRow } from '../ui/Matches';

export function MatchesPage() {
  const { matches, decks } = useApp();
  const navigate = useNavigate();
  const score = scoreOf(matches), live = new Map(decks.map((d) => [d.id, d]));
  return (
    <main className="page narrow">
      <header className="top"><div className="crumbs"><Link to="/decks" className="icon-btn" aria-label="Voltar aos decks"><Icon name="back" /></Link><span>Decks</span></div><h1>Partidas</h1>
        {matches.length > 0 && <p className="tally"><b>{rateText(score)} de vitórias</b> em {plural(score.total, 'partida', 'partidas')}: {scoreText(score)}</p>}</header>
      {matches.length ? <>
        <section className="block"><h2>Por deck</h2><ul>{byDeck(matches).map((g) => { const d = live.get(g.key); return <li key={g.key}><ScoreRow title={d?.name ?? g.of.name} sub={d ? undefined : 'Deck excluído'} code={(d?.leader ?? g.of.leader)?.code} score={g.score} onOpen={d && (() => void navigate(`/decks/${g.key}?aba=partidas`))} /></li>; })}</ul></section>
        <section className="block"><h2>Últimas partidas</h2><MatchList matches={matches} showDeck /></section>
      </> : <Empty title="Nenhuma partida ainda"><p>Abra um deck, vá em "Partidas" e registre o resultado depois de jogar.</p><Link className="btn primary" to="/decks">Ver decks</Link></Empty>}
    </main>
  );
}

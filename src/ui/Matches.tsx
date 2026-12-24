import { useState, type FormEvent } from 'react';
import { byOpponent, byRecent, byTurn, newMatch, rateText, recentOpponents, RESULT, scoreOf, scoreText, type Score } from '../domain/matches';
import type { Deck, Match, MatchResult } from '../domain/types';
import { isIsoDate } from '../domain/validate';
import { localDate, repo, useApp } from '../data/store';
import { Empty, Segmented, toast } from './bits';
import { CardImage } from './CardGrid';
import { LeaderPicker, useArt } from './DeckPicker';
import { Icon } from './Icon';
import { date, plural } from './labels';
import { Sheet } from './Sheet';

const PAGE = 20;
type Turn = 'first' | 'second' | 'none';
const turnOf = (first: boolean | null): Turn => (first === null ? 'none' : first ? 'first' : 'second');

export function ScoreRow({ title, sub, code, score, onOpen }: { title: string; sub?: string; code?: string | null; score: Score; onOpen?: () => void }) {
  const art = useArt();
  const body = <><span className="row-art">{code && <CardImage src={art(code).src} name="" code="" />}</span><span className="row-text"><b>{title}</b>{sub && <small>{sub}</small>}<small>{scoreText(score)}</small></span><span className="row-value"><b>{rateText(score)}</b><small>de vitórias</small></span></>;
  return onOpen ? <button type="button" className="row" onClick={onOpen}>{body}</button> : <div className="row">{body}</div>;
}

export function MatchList({ matches, showDeck = false }: { matches: Match[]; showDeck?: boolean }) {
  const art = useArt();
  const { decks } = useApp();
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<Match | null>(null);
  const list = byRecent(matches);
  return <>
    <ul>{list.slice(0, limit).map((m) => <li key={m.id}><button type="button" className="row match" data-result={m.result} onClick={() => setEditing(m)}>
      <span className="row-art">{m.opponent && <CardImage src={art(m.opponent.code).src} name="" code="" />}</span>
      <span className="row-text"><b>{m.opponent ? `Contra ${m.opponent.name}` : 'Adversário não anotado'}</b><small>{[showDeck && (decks.find((d) => d.id === m.deckId)?.name ?? m.deck.name), m.opponent?.code, m.first !== null && (m.first ? 'comecei' : 'comecei depois')].filter(Boolean).join(' · ')}</small>{m.note && <small>{m.note}</small>}</span>
      <span className="row-value"><b>{RESULT[m.result]}</b><small>{date(m.date)}</small></span></button></li>)}</ul>
    {list.length > limit && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Mostrar mais {Math.min(PAGE, list.length - limit)}</button>}
    {editing && <MatchForm match={editing} onClose={() => setEditing(null)} />}
  </>;
}

/** Aba "Partidas" de um deck. */
export function DeckMatches({ deck }: { deck: Deck }) {
  const { matches } = useApp();
  const [adding, setAdding] = useState(false);
  const mine = matches.filter((m) => m.deckId === deck.id), score = scoreOf(mine), turn = byTurn(mine), rivals = byOpponent(mine);
  const add = <button type="button" className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" />Registrar partida</button>;
  return (
    <section className="block">
      {mine.length ? <>
        <div className="worth"><p className="worth-total">{rateText(score)}</p><p className="hint">de vitórias em {plural(score.total, 'partida', 'partidas')}: {scoreText(score)}.</p></div>
        {turn.first.total + turn.second.total > 0 && <dl className="worth-parts">{([['Começando', turn.first], ['Começando depois', turn.second]] as const).map(([label, s]) => <div key={label}><dt>{label}</dt><dd>{s.total ? `${rateText(s)} em ${s.total}` : 'Sem partidas'}</dd></div>)}</dl>}
        <div className="actions">{add}</div>
        {rivals.length > 0 && <div><h2>Contra cada Leader</h2><ul>{rivals.map((r) => <li key={r.key}><ScoreRow title={r.of.name} sub={r.key} code={r.key} score={r.score} /></li>)}</ul></div>}
        <div><h2>Últimas partidas</h2><MatchList matches={mine} /></div>
      </> : <Empty title="Nenhuma partida ainda"><p>Registre o resultado depois de jogar para ver a taxa de vitória, contra quem e começando ou não.</p>{add}</Empty>}
      {adding && <MatchForm deck={deck} onClose={() => setAdding(false)} />}
    </section>
  );
}

export function MatchForm({ deck, match, onClose }: { deck?: Deck; match?: Match; onClose: () => void }) {
  const { matches } = useApp();
  const [result, setResult] = useState<MatchResult | null>(match?.result ?? null);
  const [turn, setTurn] = useState<Turn>(turnOf(match?.first ?? null));
  const [opponent, setOpponent] = useState(match?.opponent ?? null);
  const [day, setDay] = useState(match?.date ?? localDate());
  const [note, setNote] = useState(match?.note ?? '');
  const [picking, setPicking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recent = recentOpponents(matches, 5);
  const chips = opponent && !recent.some((o) => o.code === opponent.code) ? [opponent, ...recent] : recent;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!result) return setError('Escolha o resultado.');
    if (!isIsoDate(day)) return setError('Escolha a data da partida.');
    const details = { result, first: turn === 'none' ? null : turn === 'first', opponent, date: day, note: note.trim() };
    await repo.saveMatch(match ? { ...match, ...details } : newMatch(deck!, details));
    toast(match ? 'Partida atualizada' : 'Partida registrada');
    onClose();
  };
  if (picking) return <LeaderPicker format="extra" onClose={() => setPicking(false)} onPick={(c) => { setOpponent({ code: c.code, name: c.name }); setPicking(false); }} />;
  return (
    <Sheet title={match ? 'Editar partida' : 'Registrar partida'} onClose={onClose}>
      <form className="lot-editor" onSubmit={(e) => void submit(e)} noValidate>
        <div className="field"><span>Resultado</span><Segmented label="Resultado" value={result ?? ('' as MatchResult)} options={[['win', 'Vitória'], ['loss', 'Derrota'], ['draw', 'Empate']]} onChange={(r) => { setResult(r); setError(null); }} /></div>
        <div className="field"><span>Quem começou</span><Segmented label="Quem começou" value={turn} options={[['first', 'Eu'], ['second', 'Adversário'], ['none', 'Não anotei']]} onChange={setTurn} /></div>
        <div className="field"><span>Leader do adversário</span><div className="chips">{chips.map((o) => <button key={o.code} type="button" aria-pressed={opponent?.code === o.code} onClick={() => setOpponent(opponent?.code === o.code ? null : o)}>{o.name} <small>{o.code}</small></button>)}
          <button type="button" onClick={() => setPicking(true)}>{chips.length ? 'Outro…' : 'Escolher Leader'}</button></div></div>
        <div className="form"><label>Data<input type="date" value={day} max={localDate()} onChange={(e) => { setDay(e.target.value); setError(null); }} /></label>
          <label className="wide">Observação<textarea rows={2} maxLength={500} placeholder="Ex.: torneio da loja, rodada 2" value={note} onChange={(e) => setNote(e.target.value)} /></label></div>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button type="submit" className="btn primary">Salvar</button><button type="button" className="btn" onClick={onClose}>Cancelar</button>
          {match && <button type="button" className="btn danger" onClick={() => (confirming ? void repo.removeMatch(match.id).then(() => { toast('Partida excluída'); onClose(); }) : setConfirming(true))}>{confirming ? 'Confirmar exclusão' : 'Excluir'}</button>}</div>
      </form>
    </Sheet>
  );
}

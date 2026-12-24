import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { cardOf, deckCoverage, deckTotal, DECK_SIZE, newDeck, parseDeck, validateDeck } from '../domain/deck';
import { rateText, scoreOf } from '../domain/matches';
import type { Format } from '../domain/regulation';
import type { Deck } from '../domain/types';
import { localDate, repo, useApp } from '../data/store';
import { Empty, Segmented } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { useArt } from '../ui/DeckPicker';
import { Icon } from '../ui/Icon';
import { COLOR, plural } from '../ui/labels';
import { Sheet } from '../ui/Sheet';
import { useMoney } from '../ui/useMoney';

export const FORMATS = [['standard', 'Standard'], ['extra', 'Extra']] as const;

export function DecksPage() {
  const { decks, matches } = useApp();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState<'new' | 'import' | null>(null);
  const create = async (d: Deck) => { await repo.saveDeck(d); void navigate(`/decks/${d.id}`); };
  return (
    <main className="page narrow">
      <header className="top"><div className="toolbar"><h1>Decks</h1>{matches.length > 0 && <Link className="btn" to="/partidas"><Icon name="trophy" />Partidas</Link>}</div>{decks.length > 0 && <div className="actions"><button type="button" className="btn primary" onClick={() => setSheet('new')}><Icon name="plus" />Novo deck</button><button type="button" className="btn" onClick={() => setSheet('import')}>Importar lista</button></div>}</header>
      {decks.length ? <ul>{decks.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt)).map((d) => <li key={d.id}><DeckRow deck={d} /></li>)}</ul>
        : <Empty title="Nenhum deck ainda"><p>Monte com as cartas do catálogo ou cole uma lista do OPTCGSim. O app confere as regras e mostra o que falta comprar.</p>
          <div className="actions"><button type="button" className="btn primary" onClick={() => setSheet('new')}>Criar deck</button><button type="button" className="btn" onClick={() => setSheet('import')}>Importar lista</button></div></Empty>}
      {sheet === 'new' && <DeckForm onClose={() => setSheet(null)} onSave={(name, format) => create(newDeck(name, format))} />}
      {sheet === 'import' && <ImportDeck onClose={() => setSheet(null)} onSave={create} />}
    </main>
  );
}

function DeckRow({ deck: d }: { deck: Deck }) {
  const { index, ownedByCode, pricing, matches } = useApp();
  const score = scoreOf(matches.filter((x) => x.deckId === d.id));
  const m = useMoney();
  const art = useArt();
  const leader = d.leader && cardOf(index, d.leader.code);
  const errors = validateDeck(d, index, { today: localDate() }).filter((i) => i.level === 'error').length;
  const c = deckCoverage(d, index, ownedByCode, pricing), total = deckTotal(d);
  return (
    <Link to={`/decks/${d.id}`} className="row">
      <span className="row-art">{d.leader && <CardImage src={art(d.leader.code).src} name="" code="" />}</span>
      <span className="row-text"><b>{d.name}</b><small>{[d.leader?.name ?? 'Sem Leader', leader?.colors.map((x) => COLOR[x]).join('/'), d.format === 'standard' ? 'Standard' : 'Extra'].filter(Boolean).join(' · ')}</small>
        <small>{total < DECK_SIZE ? `${total} de ${DECK_SIZE} cartas` : errors ? <span className="error">{plural(errors, 'problema', 'problemas')}</span> : 'Dentro das regras'}{score.total > 0 && ` · ${rateText(score)} de vitórias em ${score.total}`}</small></span>
      {c.need > 0 && <span className="row-value"><b>{c.have}/{c.need}</b><small>{c.missing.length ? c.unpriced === c.need - c.have ? 'sem preço' : `faltam ${m.format(c.cost)}` : 'tenho tudo'}</small></span>}
    </Link>
  );
}

export function DeckForm({ deck, onSave, onClose, onDelete }: { deck?: Deck; onSave: (name: string, format: Format, note: string) => Promise<void>; onClose: () => void; onDelete?: () => void }) {
  const [name, setName] = useState(deck?.name ?? '');
  const [format, setFormat] = useState<Format>(deck?.format ?? 'standard');
  const [note, setNote] = useState(deck?.note ?? '');
  const [confirming, setConfirming] = useState(false);
  const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim()) void onSave(name.trim(), format, note.trim()); };
  return (
    <Sheet title={deck ? 'Editar deck' : 'Novo deck'} onClose={onClose}>
      <form onSubmit={submit} className="lot-editor">
        <div className="form"><label className="wide">Nome<input autoFocus required maxLength={60} placeholder="Ex.: Luffy vermelho" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <div className="wide field"><span>Formato</span><Segmented label="Formato" value={format} options={FORMATS} onChange={setFormat} /></div>
          {deck && <label className="wide">Observação<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} /></label>}</div>
        <p className="hint">{format === 'standard' ? 'Standard: só os blocos mais recentes. É o formato dos torneios oficiais principais.' : 'Extra: cartas de todos os blocos. As banidas continuam de fora.'}</p>
        <div className="actions"><button type="submit" className="btn primary">{deck ? 'Salvar' : 'Criar deck'}</button><button type="button" className="btn" onClick={onClose}>Cancelar</button>
          {onDelete && <button type="button" className="btn danger" onClick={() => (confirming ? onDelete() : setConfirming(true))}>{confirming ? 'Confirmar exclusão' : 'Excluir deck'}</button>}</div>
        {confirming && <p className="hint">Só a lista do deck some. As cartas continuam na coleção, e as partidas, no registro.</p>}
      </form>
    </Sheet>
  );
}

function ImportDeck({ onSave, onClose }: { onSave: (d: Deck) => Promise<void>; onClose: () => void }) {
  const { index } = useApp();
  const [text, setText] = useState('');
  const [name, setName] = useState('');
  const [format, setFormat] = useState<Format>('standard');
  const p = parseDeck(text, index);
  const total = p.cards.reduce((n, c) => n + c.quantity, 0);
  const fallback = p.leader?.name ?? 'Deck importado';
  return (
    <Sheet title="Importar lista" onClose={onClose} footer={<><button type="button" className="btn primary" disabled={!total && !p.leader} onClick={() => void onSave(newDeck(name.trim() || fallback, format, { leader: p.leader, cards: p.cards }))}>Criar deck</button><button type="button" className="btn" onClick={onClose}>Cancelar</button></>}>
      <p className="hint">Cole a lista do OPTCGSim ou de outro site. Uma carta por linha, como <code>4xOP01-016</code>.</p>
      <textarea className="bulk-input" rows={8} aria-label="Lista do deck" placeholder={'1xOP01-001\n4xOP01-016\n4xOP01-025'} value={text} autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(e) => setText(e.target.value)} />
      <div className="form"><label className="wide">Nome<input maxLength={60} placeholder={fallback} value={name} onChange={(e) => setName(e.target.value)} /></label><div className="wide field"><span>Formato</span><Segmented label="Formato" value={format} options={FORMATS} onChange={setFormat} /></div></div>
      {text.trim() && <div className="notice" role="status">
        <p><b>{p.leader ? `Leader: ${p.leader.code} ${p.leader.name}` : 'Nenhum Leader na lista'}</b><br />{plural(total, 'carta', 'cartas')} em {plural(p.cards.length, 'código', 'códigos')}</p>
        {p.problems.length > 0 && <><p className="error">{plural(p.problems.length, 'linha fica', 'linhas ficam')} de fora:</p><ul>{p.problems.slice(0, 20).map((x, i) => <li key={i}>{x.raw}: {x.reason}</li>)}</ul></>}
        {p.ignored.length > 0 && <p>{plural(p.ignored.length, 'linha sem código foi ignorada', 'linhas sem código foram ignoradas')}: {p.ignored.slice(0, 5).join(' / ')}{p.ignored.length > 5 && '…'}</p>}
      </div>}
    </Sheet>
  );
}

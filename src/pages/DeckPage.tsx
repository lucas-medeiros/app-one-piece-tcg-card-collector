import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { snapshotOf } from '../domain/collection';
import { cardOf, deckCoverage, deckLines, deckStats, deckText, deckTotal, DECK_SIZE, leaderRules, newDeck, validateDeck, type Coverage, type DeckLine, type Issue } from '../domain/deck';
import { REGULATION } from '../domain/regulation';
import type { Deck } from '../domain/types';
import { localDate, repo, useApp } from '../data/store';
import { Empty, Ruler, Segmented, toast } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { CardRow } from '../ui/CardRow';
import { DeckNumbers } from '../ui/DeckCharts';
import { CopiesStepper, DeckPicker, LeaderPicker, useArt } from '../ui/DeckPicker';
import { Icon } from '../ui/Icon';
import { DeckMatches } from '../ui/Matches';
import { COLOR, date, plural } from '../ui/labels';
import { TextSheet } from '../ui/TextSheet';
import { useCardParam } from '../ui/useCardParam';
import { useMoney } from '../ui/useMoney';
import { DeckForm } from './DecksPage';

export function DeckPage() {
  const { decks } = useApp();
  const { id } = useParams();
  const d = decks.find((x) => x.id === id);
  if (!d) return <main className="page"><Empty title="Deck não encontrado"><Link to="/decks">Ver todos os decks</Link></Empty></main>;
  return <DeckView key={d.id} d={d} />;
}

type Tab = 'cards' | 'numbers' | 'missing' | 'matches';

function DeckView({ d }: { d: Deck }) {
  const { index, ownedByCode, pricing } = useApp();
  const navigate = useNavigate();
  const { open } = useCardParam();
  const art = useArt();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('aba') === 'partidas' ? 'matches' : 'cards');
  const [sheet, setSheet] = useState<'edit' | 'leader' | 'cards' | 'text' | null>(null);
  const close = () => setSheet(null);
  const lines = deckLines(d, index), total = deckTotal(d);
  const leader = d.leader && cardOf(index, d.leader.code);
  const issues = validateDeck(d, index, { today: localDate() });
  const coverage = deckCoverage(d, index, ownedByCode, pricing);
  const don = leader ? leaderRules(leader).don : 10;
  const leaderArt = d.leader && art(d.leader.code);
  const bad = new Set(issues.filter((i) => i.level === 'error').flatMap((i) => i.codes));

  return (
    <main className="page narrow">
      <header className="top">
        <div className="crumbs"><Link to="/decks" className="icon-btn" aria-label="Voltar aos decks"><Icon name="back" /></Link><span>Decks</span></div>
        <div className="toolbar set-title"><h1>{d.name}</h1><button type="button" className="btn" onClick={() => setSheet('edit')}><Icon name="edit" />Editar</button></div>
      </header>
      <div className="deck-leader" data-bad={!!d.leader && bad.has(d.leader.code)}>
        <button type="button" className="tile-art" aria-label={d.leader ? `Abrir ${d.leader.code} ${d.leader.name}` : 'Escolher Leader'} onClick={() => (leaderArt?.id ? open(leaderArt.id) : setSheet('leader'))}>
          {d.leader ? <CardImage eager src={leaderArt!.src} name={d.leader.name} code={d.leader.code} /> : <span className="no-art"><Icon name="plus" />Leader</span>}</button>
        <div>
          {d.leader ? <p><b>{d.leader.name}</b><br /><span className="hint">{[d.leader.code, leader?.colors.map((c) => COLOR[c]).join('/'), leader?.life != null && `vida\u00a0${leader.life}`].filter(Boolean).join(' · ')}</span></p> : <p className="hint">O Leader define as cores do deck.</p>}
          <button type="button" className="btn" onClick={() => setSheet('leader')}>{d.leader ? 'Trocar Leader' : 'Escolher Leader'}</button>
        </div>
      </div>
      <div className="progress deck-count"><Ruler have={Math.min(total, DECK_SIZE)} total={DECK_SIZE} label="Cartas no deck" /><span className="count"><b>{total}</b>/{DECK_SIZE}</span></div>
      <Issues issues={issues} started={total > 0 || !!d.leader} format={d.format} don={don} />
      {d.note && <p className="deck-note">{d.note}</p>}
      <div className="actions deck-actions"><button type="button" className="btn primary" onClick={() => setSheet('cards')}><Icon name="plus" />Adicionar cartas</button>
        <button type="button" className="btn" disabled={!total && !d.leader} onClick={() => setSheet('text')}><Icon name="list" />Exportar</button></div>
      <Segmented label="Ver" value={tab} options={[['cards', 'Cartas'], ['numbers', 'Números'], ['missing', 'O que falta'], ['matches', 'Partidas']]} onChange={setTab} />

      {tab === 'cards' && (lines.length ? groups(lines).map(([title, list]) => <section key={title} className="deck-group">
        <h2>{title} <span className="count">{list.reduce((n, l) => n + l.quantity, 0)}</span></h2>
        <ul>{list.map((l) => <li key={l.code} className="deck-line" data-bad={bad.has(l.code)}><LineInfo line={l} have={ownedByCode.get(l.code) ?? 0} /><CopiesStepper deck={d} card={l} /></li>)}</ul></section>)
        : <Empty title="Nenhuma carta ainda"><p>{d.leader ? 'Toque em "Adicionar cartas": a busca já mostra só o que este Leader aceita.' : 'Comece pelo Leader: a busca passa a mostrar só o que ele aceita.'}</p></Empty>)}
      {tab === 'numbers' && (total ? <DeckNumbers stats={deckStats(d, index)} /> : <Empty title="Sem cartas para contar" />)}
      {tab === 'missing' && <Missing d={d} c={coverage} />}
      {tab === 'matches' && <DeckMatches deck={d} />}

      {sheet === 'cards' && <DeckPicker deck={d} onClose={close} />}
      {sheet === 'leader' && <LeaderPicker format={d.format} onClose={close} onPick={(c) => { void repo.editDeck(d.id, (x) => ({ ...x, leader: { code: c.code, name: c.name } })); close(); }} />}
      {sheet === 'text' && <TextSheet title="Lista do deck" fileName={`${d.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'deck'}.txt`} text={deckText(d, index)} onClose={close} />}
      {sheet === 'edit' && <DeckForm deck={d} onClose={close} onSave={async (name, format, note) => { await repo.editDeck(d.id, (x) => ({ ...x, name, format, note })); close(); }}
        onDelete={() => void repo.removeDeck(d.id).then(() => navigate('/decks', { replace: true }))} />}
      <p className="deck-copy"><button type="button" className="link" onClick={() => { const copy = newDeck(`${d.name} (cópia)`.slice(0, 60), d.format, { leader: d.leader, cards: d.cards }); void repo.saveDeck(copy).then(() => { toast('Deck duplicado'); void navigate(`/decks/${copy.id}`); }); }}>Duplicar este deck</button></p>
    </main>
  );
}

function groups(lines: DeckLine[]): [string, DeckLine[]][] {
  const titles = { Character: 'Characters', Event: 'Events', Stage: 'Stages' } as Record<string, string>;
  return [...Map.groupBy(lines, (l) => titles[l.card?.type ?? ''] ?? 'Outras')];
}

function LineInfo({ line: l, have }: { line: DeckLine; have: number }) {
  const { open } = useCardParam();
  const a = useArt()(l.code);
  const c = l.card;
  return (
    <button type="button" className="deck-info" onClick={() => a.id && open(a.id)}>
      <span className="row-art"><CardImage src={a.src} name="" code="" /></span>
      <span className="row-text"><b>{l.name || l.code}</b><small>{[l.code, c?.cost != null && `custo ${c.cost}`, c?.counter && `+${c.counter}`].filter(Boolean).join(' · ')}</small>
        <small>{have >= l.quantity ? 'Tenho todas' : <span className="lack">Faltam {l.quantity - have}</span>}</small></span>
    </button>
  );
}

function Issues({ issues, started, format, don }: { issues: Issue[]; started: boolean; format: Deck['format']; don: number }) {
  const errors = issues.filter((i) => i.level === 'error');
  return (
    <div className="notice" role="status">
      {errors.length === 0 ? <p><b>Dentro das regras do {format === 'standard' ? 'Standard' : 'Extra'}.</b></p> : !started ? <p>Escolha 1 Leader e {DECK_SIZE} cartas.</p>
        : <ul className="issues">{errors.map((i) => <li key={i.text} className={i.codes.length ? 'error' : undefined}>{i.text}</li>)}</ul>}
      {started && issues.length > errors.length && <ul className="issues">{issues.slice(errors.length).map((i) => <li key={i.text}>{i.text}</li>)}</ul>}
      {don !== 10 && <p>Este Leader usa um deck de {don} DON!!, em vez de 10.</p>}
      <p className="fine">Lista de banidas de <a href={REGULATION.url} target="_blank" rel="noreferrer">{date(REGULATION.effectiveFrom)}</a>, conferida em {date(REGULATION.checkedAt)}.</p>
    </div>
  );
}

function Missing({ d, c }: { d: Deck; c: Coverage }) {
  const { stored, wishlist, pricing } = useApp();
  const m = useMoney();
  const [listing, setListing] = useState(false);
  if (!c.need) return <Empty title="Nada para comparar"><p>Adicione cartas para ver quanto do deck você já tem.</p></Empty>;
  const wished = new Set(wishlist.map((w) => w.printingId));
  const toWish = c.missing.flatMap((l) => (l.cheapest && !wished.has(l.cheapest.printing.id) ? [l] : []));
  const wishAll = async () => {
    const now = new Date().toISOString();
    for (const l of toWish) await repo.saveWish({ printingId: l.cheapest!.printing.id, snapshot: snapshotOf(l.cheapest!), priority: 2, targetPrice: null, currency: pricing.currency, note: `${l.missing}x para ${d.name}`, createdAt: now });
    toast(plural(toWish.length, 'carta posta nos desejos', 'cartas postas nos desejos'));
  };
  const text = [`O que falta para ${d.name}`, '', ...c.missing.map((l) => `${l.missing}x ${l.code} ${l.name}`)].join('\n');
  return (
    <section className="block">
      <p className="tally">Você tem <b>{c.have} de {c.need}</b> cartas, contando o Leader.</p>
      {c.missing.length ? <>
        <div className="worth"><p className="worth-total">{m.format(c.cost)}</p>
          <p className="hint">Para completar, pela variante mais barata de cada carta.{c.unpriced > 0 && ` ${plural(c.unpriced, 'carta sem preço ficou', 'cartas sem preço ficaram')} de fora.`} {stored.prices.source}, {date(stored.prices.updatedAt)}.{pricing.currency === 'BRL' && pricing.rate && ` Dólar a ${pricing.rate.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 4 })}.`} Sem frete nem impostos.</p></div>
        <div className="actions"><button type="button" className="btn primary" onClick={() => setListing(true)}><Icon name="list" />Lista de compra</button>
          <button type="button" className="btn" disabled={!toWish.length} onClick={() => void wishAll()}><Icon name="heart" />{toWish.length ? 'Pôr nos desejos' : 'Já nos desejos'}</button></div>
        <ul>{c.missing.map((l) => <li key={l.code}><CardRow id={l.cheapest?.printing.id ?? l.code} snapshot={{ code: l.code, name: l.name, label: '', setCode: '' }} detail={`Faltam ${l.missing}`}
          value={l.unit === null ? 'Sem preço' : m.format(l.unit * l.missing)} sub={l.unit !== null && l.missing > 1 && `${m.format(l.unit)} cada`} /></li>)}</ul>
      </> : <p className="notice"><b>Você tem o deck completo.</b></p>}
      <p className="hint">Conta todas as variantes e condições. Cópias usadas em outro deck também entram.</p>
      {listing && <TextSheet title="Lista de compra" fileName="faltam-no-deck.txt" text={text} onClose={() => setListing(false)} />}
    </section>
  );
}

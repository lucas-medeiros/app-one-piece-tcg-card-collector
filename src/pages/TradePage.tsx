import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { imageUrl, type Entry } from '../domain/catalogIndex';
import { spareCopies } from '../domain/collection';
import { applyFilters, NO_FILTERS } from '../domain/filters';
import { parseDecimal } from '../domain/money';
import { cardLine } from '../domain/progress';
import { addCopy, balance, copiesOf, editLine, emptyTrade, isEmpty, lineFor, lineValue, MAX_COPIES, parseTrade, takeCopy, tradeSummary, type SideName, type SideTotal, type Trade, type TradeLine, type TradeSide } from '../domain/trade';
import type { Finish } from '../domain/types';
import type { TradeUndo } from '../data/collectionRepo';
import { repo, useApp } from '../data/store';
import { Empty, Segmented, toast } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { Icon } from '../ui/Icon';
import { date, plural, VARIANT } from '../ui/labels';
import { Sheet } from '../ui/Sheet';
import { CollectionNav } from '../ui/Subnav';
import { TextSheet } from '../ui/TextSheet';
import { TradeDone } from '../ui/TradeDone';
import { useCardParam } from '../ui/useCardParam';
import { useMoney } from '../ui/useMoney';

const DRAFT = 'troca', PAGE = 60;
const decimal = (v: number | null) => (v === null ? '' : String(v).replace('.', ','));
const variantOf = (e: Entry) => e.printing.label || VARIANT[e.printing.kind];

export function TradePage() {
  const { index, pricing, stored } = useApp();
  const m = useMoney();
  const [trade, setTrade] = useState<Trade>(() => parseTrade(localStorage.getItem(DRAFT), (id) => index.byId.has(id)));
  useEffect(() => { if (isEmpty(trade)) localStorage.removeItem(DRAFT); else localStorage.setItem(DRAFT, JSON.stringify(trade)); }, [trade]);
  const change = useCallback((side: SideName, f: (s: TradeSide) => TradeSide) => setTrade((t) => ({ ...t, [side]: f(t[side]) })), []);
  const [picking, setPicking] = useState<SideName | null>(null);
  const [sharing, setSharing] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [closing, setClosing] = useState(false);
  const [done, setDone] = useState<{ undo: TradeUndo; trade: Trade } | null>(null);
  const undo = async () => {
    if (await repo.undoTrade(done!.undo)) { setTrade(done!.trade); toast('Troca desfeita'); } else toast('Essas cartas mudaram depois da troca. Ajuste na coleção.');
    setDone(null);
  };
  const b = balance(pricing, trade), empty = isEmpty(trade);
  const { source, updatedAt } = stored.prices;
  const nameOf = (id: string) => { const e = index.byId.get(id)!; return `${cardLine(e)}, ${e.set.code}`; };

  return (
    <main className="page narrow">
      <header className="top"><h1>Trocas</h1><CollectionNav /></header>
      {done && empty && <div className="notice" role="status"><p><b>Troca registrada na coleção.</b></p><button type="button" className="btn" onClick={() => void undo()}>Desfazer</button></div>}
      <section className="trade-result" aria-live="polite">
        <dl><div><dt>Você dá</dt><dd>{m.format(b.give.value)}</dd></div><div><dt>Você recebe</dt><dd>{m.format(b.get.value)}</dd></div></dl>
        {empty ? <p className="hint">Escolha as cartas dos dois lados para ver quem fica com a diferença. A coleção só muda quando você tocar em "Troca feita".</p>
          : <><p className="trade-verdict" data-side={b.diff > 0 ? 'get' : b.diff < 0 ? 'give' : 'even'}>{b.partial && 'Por enquanto, '}{b.diff === 0 ? (b.partial ? 'valores iguais' : 'Valores iguais') : <><b>{m.format(Math.abs(b.diff))}</b> {b.diff > 0 ? 'a seu favor' : 'a favor da outra pessoa'}</>}</p>
            {b.pct !== null && b.diff !== 0 && <p className="hint">Você recebe {Math.abs(b.pct).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% {b.diff > 0 ? 'a mais' : 'a menos'} do que dá.</p>}
            {b.partial && <p className="error">{missing(b.give, b.get)}</p>}</>}
      </section>
      <Side side="give" title="Você dá" state={trade.give} change={change} onPick={() => setPicking('give')} />
      <Side side="get" title="Você recebe" state={trade.get} change={change} onPick={() => setPicking('get')} />
      {!empty && <div className="actions trade-end">
        <button type="button" className="btn primary" disabled={!trade.give.lines.length && !trade.get.lines.length} onClick={() => setClosing(true)}><Icon name="swap" />Troca feita</button>
        <button type="button" className="btn" onClick={() => setSharing(true)}><Icon name="list" />Resumo em texto</button>
        <button type="button" className="btn" onBlur={() => setClearing(false)} onClick={() => { if (clearing) setTrade(emptyTrade()); setClearing(!clearing); }}>{clearing ? 'Confirmar: limpar tudo' : 'Limpar'}</button></div>}
      <p className="fine trade-source">Preços: {source}, {date(updatedAt)}. Não consideram condição nem graduação; para esses casos, combine um valor.</p>
      {picking && <TradePicker side={picking} state={trade[picking]} change={change} onClose={() => setPicking(null)} />}
      {closing && <TradeDone trade={trade} onClose={() => setClosing(false)} onDone={(u) => { setDone({ undo: u, trade }); setTrade(emptyTrade()); setClosing(false); scrollTo(0, 0); }} />}
      {sharing && <TextSheet title="Resumo da troca" fileName="troca.txt" text={tradeSummary(pricing, trade, nameOf, m.format, `Preços: ${source}, ${date(updatedAt)}`)} onClose={() => setSharing(false)} />}
    </main>
  );
}

function missing(...sides: SideTotal[]) {
  const n = sides.reduce((x, s) => x + s.unpriced, 0);
  return n ? `${plural(n, 'carta está', 'cartas estão')} sem preço e fora da conta. Combine um valor para comparar direito.` : 'Sem câmbio, os valores em reais ficam fora da conta. Informe o dólar em Ajustes.';
}

type Change = (side: SideName, f: (s: TradeSide) => TradeSide) => void;

function Side({ side, title, state, change, onPick }: { side: SideName; title: string; state: TradeSide; change: Change; onPick: () => void }) {
  const [cash, setCash] = useState(() => decimal(state.cashBrl));
  const value = cash.trim() ? parseDecimal(cash) : null, bad = cash.trim() !== '' && value === null;
  // "Limpar" zera o dinheiro por fora do campo.
  useEffect(() => { if (state.cashBrl === null) setCash((t) => (parseDecimal(t) ? '' : t)); }, [state.cashBrl]);
  const n = copiesOf(state);
  return (
    <section className="trade-side" aria-label={title}>
      <div className="toolbar"><h2>{title} {n > 0 && <span className="count">{plural(n, 'carta', 'cartas')}</span>}</h2>
        <button type="button" className="btn" onClick={onPick}><Icon name="plus" />{side === 'give' ? 'Da coleção' : 'Do catálogo'}</button></div>
      {state.lines.length > 0 && <ul>{state.lines.map((l, i) => <Line key={`${l.id}|${i}`} side={side} line={l} total={copiesOf(state, l.id)} onChange={(patch) => change(side, (s) => editLine(s, i, patch))} />)}</ul>}
      <label className="trade-cash">Dinheiro junto, em reais<input inputMode="decimal" placeholder="0,00" value={cash} aria-invalid={bad} onChange={(e) => {
        setCash(e.target.value);
        const v = e.target.value.trim() ? parseDecimal(e.target.value) : null;
        change(side, (s) => ({ ...s, cashBrl: v || null }));
      }} /></label>
      {bad && <p className="error" role="alert">Valor não reconhecido e fora da conta. Use o formato 12,50.</p>}
    </section>
  );
}

function Line({ side, line, total, onChange }: { side: SideName; line: TradeLine; total: number; onChange: (patch: Partial<TradeLine>) => void }) {
  const { index, pricing, owned } = useApp();
  const m = useMoney();
  const { open } = useCardParam();
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const e = index.byId.get(line.id)!, value = lineValue(pricing, line), have = owned.get(line.id)?.total ?? 0;
  const name = `${e.card.numbered ? e.card.code : 'DON!!'} ${e.card.name}`;
  const submit = (ev: FormEvent) => {
    ev.preventDefault();
    const v = editing!.trim() ? parseDecimal(editing!) : null;
    if (editing!.trim() && v === null) return setError(true);
    onChange({ agreedBrl: v });
    setEditing(null);
  };
  return (
    <li className="trade-line">
      <button type="button" className="row-art" aria-label={`Abrir ${name}`} onClick={() => open(line.id)}><CardImage src={imageUrl(index.catalog, e.printing, 'small')} name="" code="" /></button>
      <div className="row-text"><b>{name}</b><small>{[e.set.code, variantOf(e), line.language === 'JP' && 'japonesa'].filter(Boolean).join(' · ')}</small>
        {side === 'give' && total > have && <small className="lack">{have ? `Você só tem ${have}` : 'Você não tem mais esta carta'}</small>}
        {e.printing.finishes.length > 1 && <select aria-label={`Acabamento de ${name}`} value={line.finish ?? 'normal'} onChange={(ev) => onChange({ finish: ev.target.value as Finish })}><option value="normal">Normal</option><option value="foil">Foil</option></select>}</div>
      <div className="trade-qty"><b>{value === null ? 'Sem preço' : m.format(value * line.quantity)}</b>
        <div className="stepper"><button type="button" aria-label={`Tirar uma ${name}`} onClick={() => onChange({ quantity: line.quantity - 1 })}><Icon name="minus" /></button><output aria-label={`${line.quantity} na troca`}>{line.quantity}</output><button type="button" disabled={line.quantity >= MAX_COPIES} aria-label={`Mais uma ${name}`} onClick={() => onChange({ quantity: line.quantity + 1 })}><Icon name="plus" /></button></div></div>
      {editing === null
        ? <p className="actions"><span className="hint">{value === null ? 'A fonte não tem preço' : `${m.format(value)} cada${line.agreedBrl !== null ? ', valor combinado' : ''}`}</span><button type="button" className="link" aria-label={`${line.agreedBrl === null ? 'Combinar valor' : 'Mudar valor'} de ${name}`} onClick={() => { setError(false); setEditing(decimal(line.agreedBrl)); }}>{line.agreedBrl === null ? 'Combinar valor' : 'Mudar'}</button></p>
        : <form className="inline-form" onSubmit={submit} noValidate><label>Valor por cópia, em reais<input autoFocus inputMode="decimal" placeholder="0,00" value={editing} aria-invalid={error} onChange={(ev) => { setEditing(ev.target.value); setError(false); }} /></label>
            <button type="submit" className="btn primary">Usar</button><button type="button" className="btn" onClick={() => setEditing(null)}>Cancelar</button>
            {error ? <p className="error" role="alert">Valor não reconhecido. Use o formato 12,50.</p> : line.agreedBrl !== null && <p className="hint">Deixe vazio para voltar ao preço de mercado.</p>}</form>}
    </li>
  );
}

type Source = 'spare' | 'mine' | 'wish' | 'all';

function TradePicker({ side, state, change, onClose }: { side: SideName; state: TradeSide; change: Change; onClose: () => void }) {
  const { index, owned, ownedIds, settings, wishlist } = useApp();
  const m = useMoney();
  const { open } = useCardParam();
  const wished = useMemo(() => new Set(wishlist.map((w) => w.printingId)), [wishlist]);
  const spare = (id: string) => spareCopies(owned.get(id), settings.keepCopies);
  const [source, setSource] = useState<Source>(() => (side === 'give' ? (index.entries.some((e) => spare(e.printing.id) > 0) ? 'spare' : 'mine') : wished.size ? 'wish' : 'all'));
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const found = useMemo(() => {
    const keep = settings.keepCopies;
    const pool = source === 'all' ? index.entries : index.entries.filter(({ printing: { id } }) => (source === 'wish' ? wished.has(id) : source === 'mine' ? ownedIds.has(id) : spareCopies(owned.get(id), keep) > 0));
    return source === 'all' && !query.trim() ? [] : applyFilters(pool, { ...NO_FILTERS, query }, ownedIds);
  }, [index, source, query, wished, ownedIds, owned, settings.keepCopies]);
  const options: readonly (readonly [Source, string])[] = side === 'give' ? [['spare', 'Sobrando'], ['mine', 'Toda a coleção']] : [['wish', 'Meus desejos'], ['all', 'Todas']];
  const none = query.trim() ? 'Nenhuma carta encontrada' : { spare: 'Nenhuma cópia sobrando', mine: 'Sua coleção está vazia', wish: 'Nenhum desejo ainda', all: 'Busque a carta que você vai receber' }[source];
  return (
    <Sheet title={side === 'give' ? 'Você dá' : 'Você recebe'} onClose={onClose} footer={<button type="button" className="btn primary" onClick={onClose}>Pronto{copiesOf(state) > 0 && ` (${plural(copiesOf(state), 'carta', 'cartas')})`}</button>}>
      <Segmented label="Mostrar" value={source} options={options} onChange={(s) => { setSource(s); setLimit(PAGE); }} />
      <div className="search"><label><Icon name="search" /><input type="search" placeholder="Nome ou código" aria-label="Buscar carta" value={query} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} /></label></div>
      {found.length ? <div className="picker pool">{found.slice(0, limit).map((e) => {
        const { id } = e.printing, n = copiesOf(state, id), name = `${e.card.numbered ? e.card.code : 'DON!!'} ${e.card.name}`, have = owned.get(id)?.total ?? 0;
        return <article key={id}><button type="button" className="tile-art" aria-label={`Abrir ${name}, ${variantOf(e)}`} onClick={() => open(id)}><CardImage src={imageUrl(index.catalog, e.printing, 'small')} name={e.card.name} code={e.card.code} /></button>
          <small><b>{e.card.numbered ? e.card.code : 'DON!!'}</b> {variantOf(e)}</small><small>{m.priceOf(id)?.text ?? 'Sem preço'}{side === 'give' ? source === 'spare' ? `, sobra ${spare(id)}` : `, tem ${have}` : have > 0 ? `, tem ${have}` : ''}</small>
          <div className="stepper" data-empty={n === 0}>{n > 0 && <><button type="button" aria-label={`Tirar uma ${name}`} onClick={() => change(side, (s) => takeCopy(s, id))}><Icon name="minus" /></button><output aria-label={`${n} na troca`}>{n}</output></>}
            <button type="button" aria-label={`Pôr ${name}, ${variantOf(e)}`} disabled={side === 'give' && n >= have} onClick={() => change(side, (s) => (side === 'give' && copiesOf(s, id) >= have ? s : addCopy(s, lineFor(e, side === 'give' ? owned.get(id) : undefined))))}><Icon name="plus" /></button></div></article>;
      })}</div> : <Empty title={none}>{!query.trim() && source === 'spare' && <p>Mude para "Toda a coleção", ou ajuste em Ajustes quantas cópias quer guardar.</p>}{!query.trim() && source === 'wish' && <p>Mude para "Todas" e busque pelo nome ou código.</p>}</Empty>}
      {found.length > limit && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Mostrar mais {Math.min(PAGE, found.length - limit)}</button>}
    </Sheet>
  );
}

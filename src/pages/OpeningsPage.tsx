import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { imageUrl, type Entry } from '../domain/catalogIndex';
import { applyFilters, NO_FILTERS } from '../domain/filters';
import { copiesIn, openingResult, openingsByDate, pullCounts, splitCost, splitState, summarizeOpenings, type PulledCard } from '../domain/openings';
import type { Currency, Finish, OpenedCard, Opening, SealedProduct } from '../domain/types';
import { quote } from '../domain/value';
import { formatMoney } from '../domain/money';
import { repo, useApp } from '../data/store';
import { Arrow, Empty, Segmented, toast } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { Icon } from '../ui/Icon';
import { date, plural, RARITIES, VARIANT } from '../ui/labels';
import { OpeningForm } from '../ui/OpeningForm';
import { ProductArt, ProductPicker } from '../ui/ProductPicker';
import { Sheet } from '../ui/Sheet';
import { useCardParam } from '../ui/useCardParam';
import { useMoney } from '../ui/useMoney';
import { useChangeOpening, useProductSet } from '../ui/useOpening';

const PAGE = 60;
const variantOf = (e: Entry) => e.printing.label || VARIANT[e.printing.kind];
const nameOf = (e: Entry) => `${e.card.numbered ? e.card.code : 'DON!!'} ${e.card.name}`;

export function OpeningsPage() {
  const { openings, sealed, index, pricing } = useApp();
  const m = useMoney();
  const navigate = useNavigate();
  const [picking, setPicking] = useState(false);
  const [product, setProduct] = useState<SealedProduct | null>(null);
  const [limit, setLimit] = useState(PAGE);
  const list = useMemo(() => openingsByDate(openings), [openings]);
  const t = useMemo(() => summarizeOpenings(openings, pricing), [openings, pricing]);
  const products = useMemo(() => new Map((index.catalog.sealed ?? []).map((p) => [p.id, p])), [index]);
  return (
    <main className="page narrow">
      <header className="top"><div className="crumbs"><Link to="/selados" className="icon-btn" aria-label="Voltar aos selados"><Icon name="back" /></Link><span>Selados</span></div><h1>Aberturas</h1></header>
      {!list.length ? <Empty title="Nenhuma abertura ainda"><p>Anote um box ou booster aberto e as cartas que saíram. O app compara com o que você pagou.</p><button type="button" className="btn primary" onClick={() => setPicking(true)}>Registrar abertura</button></Empty> : <>
        {t.counted > 0 && <section className="worth">
          <p className="worth-total">{m.signed(t.gain)}</p>
          <p className="hint">{t.gain < 0 ? 'As cartas valem menos do que você pagou' : 'As cartas valem mais do que você pagou'}{t.cost > 0 && ` (${m.pct((t.gain / t.cost) * 100)})`}, a preços de hoje.</p>
          <dl className="worth-parts"><div><dt>Pagou</dt><dd>{m.format(t.cost)}</dd></div><div><dt>Cartas valem</dt><dd>{m.format(t.now)}</dd></div></dl>
          {t.left > 0 && <p className="hint">Fora da conta: {plural(t.left, 'abertura', 'aberturas')} sem preço pago ou sem cartas.</p>}
        </section>}
        <p className="actions new-opening"><button type="button" className="btn primary" onClick={() => setPicking(true)}><Icon name="plus" />Registrar abertura</button></p>
        <section className="block"><ul>{list.slice(0, limit).map((o) => { const r = openingResult(o, pricing); return <li key={o.id}><button type="button" className="row" onClick={() => void navigate(`/aberturas/${o.id}`)}>
          <ProductArt product={products.get(o.productId)} /><span className="row-text"><b>{o.snapshot.name}</b><small>{[`${o.quantity}x`, date(o.date), plural(r.copies, 'carta', 'cartas')].join(' · ')}</small></span>
          <span className="row-value"><b>{r.copies ? m.format(r.now) : 'Sem cartas'}</b>{r.gain !== null && <small><Arrow v={r.gain} />{m.signed(r.gain)}</small>}</span></button></li>; })}</ul>
          {list.length > limit && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Mostrar mais {Math.min(PAGE, list.length - limit)}</button>}</section>
      </>}
      {picking && <ProductPicker title="O que você abriu?" products={index.catalog.sealed ?? []} onClose={() => setPicking(false)} onPick={(p) => { setPicking(false); setProduct(p); }} />}
      {product && <OpeningForm product={product} setCode={index.setById.get(product.setId)?.code ?? ''} lots={sealed.filter((s) => s.productId === product.id)} onClose={() => setProduct(null)} onSaved={(id) => void navigate(`/aberturas/${id}`)} />}
    </main>
  );
}

export function OpeningPage() {
  const { openings } = useApp();
  const { id } = useParams();
  const o = openings.find((x) => x.id === id);
  if (!o) return <main className="page"><Empty title="Abertura não encontrada"><Link to="/aberturas">Ver todas as aberturas</Link></Empty></main>;
  return <OpeningView key={o.id} opening={o} />;
}

function OpeningView({ opening: o }: { opening: Opening }) {
  const { index, pricing, stored } = useApp();
  const m = useMoney();
  const navigate = useNavigate();
  const change = useChangeOpening(o.id);
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [order, setOrder] = useState<'value' | 'code'>('value');
  const [limit, setLimit] = useState(PAGE);
  const r = useMemo(() => openingResult(o, pricing), [o, pricing]);
  const counts = useMemo(() => pullCounts(o, index.byId, RARITIES, VARIANT), [o, index]);
  const rows = useMemo(() => {
    const priced = o.cards.map((c) => ({ card: c, unit: quote(pricing, c.printingId, c.finish)?.value ?? null }));
    return priced.sort((a, b) => (order === 'value' ? (b.unit ?? -1) - (a.unit ?? -1) : 0) || a.card.snapshot.code.localeCompare(b.card.snapshot.code));
  }, [o, pricing, order]);
  const query = `?abertura=${o.id}`;
  return (
    <main className="page narrow">
      <header className="top"><div className="crumbs"><Link to="/aberturas" className="icon-btn" aria-label="Voltar às aberturas"><Icon name="back" /></Link><span>{[`${o.quantity}x`, date(o.date)].join(' · ')}</span><button type="button" className="icon-btn push" aria-label="Editar abertura" onClick={() => setEditing(true)}><Icon name="edit" /></button></div>
        <h1 className="set-title">{o.snapshot.name}</h1>{o.note && <p className="hint">{o.note}</p>}</header>
      {r.copies > 0 && <section className="worth" aria-live="polite">
        <p className="worth-total">{m.format(r.now)}</p>
        {r.gain !== null ? <p>{Math.abs(r.gain) < 0.005 ? 'As cartas valem o que você pagou.' : r.gain > 0 ? <>Valeu o preço: <b>{m.format(r.gain)}</b> a mais do que você pagou.</> : <>Faltam <b>{m.format(-r.gain)}</b> para valer o que você pagou.</>}</p>
          : <p>Valor de hoje das cartas. <button type="button" className="link" onClick={() => setEditing(true)}>Informar o preço pago</button></p>}
        <dl className="worth-parts">{r.cost !== null && <div><dt>Pagou</dt><dd>{m.format(r.cost)}</dd></div>}<div><dt>No dia em que anotou</dt><dd>{m.format(r.atOpening)}</dd></div>{r.closed !== null && <div><dt>Fechado, valeria hoje</dt><dd>{m.format(r.closed)}</dd></div>}</dl>
        <ul className="pulls" aria-label="Cartas por raridade">{counts.map(([name, n]) => <li key={name}>{name} <b>{n}</b></li>)}</ul>
        {r.unpriced > 0 && <p className="hint">{plural(r.unpriced, 'carta sem preço fora', 'cartas sem preço fora')} da soma.</p>}
        <p className="hint">{stored.prices.source}, {date(stored.prices.updatedAt)}.{!o.collect && ' Estas cartas não foram postas na coleção.'}</p>
        {o.collect && r.cost !== null && r.cost > 0 && <Split opening={o} />}
      </section>}
      <section className="block"><h2>{r.copies ? plural(r.copies, 'carta', 'cartas') : 'O que saiu?'}</h2>
        <div className="actions"><Link className="btn primary" to={`/scanner${query}`}><Icon name="scan" />Escanear</Link><button type="button" className="btn" onClick={() => setPicking(true)}><Icon name="plus" />Escolher</button><Link className="btn" to={`/lote${query}`}>Digitar códigos</Link></div>
        {!r.copies ? <p className="hint">Anote todas as cartas ou só as que importam. Dá para continuar depois: tudo fica salvo aqui.{o.collect && ' Cada carta anotada também entra na coleção.'}</p> : <>
          <Segmented label="Ordem" value={order} options={[['value', 'Mais valiosas'], ['code', 'Por código']]} onChange={setOrder} />
          <ul>{rows.slice(0, limit).map(({ card, unit }) => <Pulled key={`${card.printingId}|${card.finish}`} card={card} currency={o.currency} unit={unit} change={change} />)}</ul>
          {rows.length > limit && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Mostrar mais {Math.min(PAGE, rows.length - limit)}</button>}</>}
      </section>
      {picking && <PullPicker opening={o} change={change} onClose={() => setPicking(false)} />}
      {editing && <OpeningForm product={{ id: o.productId, name: o.snapshot.name }} setCode={o.snapshot.setCode} opening={o} onClose={() => setEditing(false)} onSaved={() => setEditing(false)} onRemoved={() => void navigate('/aberturas', { replace: true })} />}
    </main>
  );
}

/** Passa o que foi pago para as cartas, para que a coleção e as vendas saibam quanto cada uma custou. */
function Split({ opening: o }: { opening: Opening }) {
  const [busy, setBusy] = useState(false);
  const state = splitState(o), possible = splitCost(o) !== null, unpriced = o.cards.reduce((n, c) => n + (c.usd === null ? c.quantity : 0), 0);
  const run = async (work: () => Promise<string>) => { if (busy) return; setBusy(true); try { toast(await work()); } finally { setBusy(false); } };
  const split = () => run(async () => {
    const missing = await repo.splitOpening(o.id);
    return missing ? `Preço dividido. ${plural(missing, 'cópia já saiu da coleção ou tem preço próprio', 'cópias já saíram da coleção ou têm preço próprio')}.` : 'Preço dividido entre as cartas';
  });
  const undo = () => run(async () => { await repo.unsplitOpening(o.id); return 'Divisão desfeita'; });
  return <div className="split">
    {state === 'done' ? <p><b>Preço dividido entre as cartas.</b> <button type="button" className="link" disabled={busy} onClick={() => void undo()}>Desfazer divisão</button></p>
      : state === 'stale' ? <><p>As cartas ou o preço mudaram desde a divisão.</p><div className="actions">{possible && <button type="button" className="btn" disabled={busy} onClick={() => void split()}><Icon name="split" />Refazer divisão</button>}<button type="button" className="btn" disabled={busy} onClick={() => void undo()}>Desfazer divisão</button></div></>
      : possible && <><button type="button" className="btn" disabled={busy} onClick={() => void split()}><Icon name="split" />Dividir o preço entre as cartas</button>
        <p className="hint">Cada carta guarda como preço pago uma parte do que você pagou, conforme o valor dela. Assim, vender uma mostra lucro. Divida depois de anotar tudo: só as anotadas recebem.</p></>}
    {possible && state !== 'stale' && unpriced > 0 && <p className="hint">{plural(unpriced, 'carta sem preço não recebe', 'cartas sem preço não recebem')} nenhuma parte.</p>}
  </div>;
}

type Change = (rows: PulledCard[]) => Promise<void>;

function Pulled({ card: c, currency, unit, change }: { card: OpenedCard; currency: Currency; unit: number | null; change: Change }) {
  const { index } = useApp();
  const m = useMoney();
  const { open } = useCardParam();
  const e = index.byId.get(c.printingId);
  const name = e ? nameOf(e) : `${c.snapshot.code} ${c.snapshot.name}`;
  const move = (entry: Entry, finish: Finish) => void change([{ entry, finish: c.finish, quantity: -c.quantity }, { entry, finish, quantity: c.quantity }]);
  return (
    <li className="trade-line">
      <button type="button" className="row-art" aria-label={`Abrir ${name}`} onClick={() => open(c.printingId)}><CardImage src={e ? imageUrl(index.catalog, e.printing, 'small') : null} name="" code="" /></button>
      <div className="row-text"><b>{name}</b><small>{e ? [e.printing.rarity, variantOf(e), unit !== null && c.quantity > 1 && `${m.format(unit)} cada`].filter(Boolean).join(' · ') : 'Fora do catálogo'}</small>{c.split && <small>custo {formatMoney(c.split.paid, currency)}{c.quantity > 1 && ' cada'}</small>}
        {e && e.printing.finishes.length > 1 && <select aria-label={`Acabamento de ${name}`} value={c.finish ?? 'normal'} onChange={(ev) => move(e, ev.target.value as Finish)}><option value="normal">Normal</option><option value="foil">Foil</option></select>}</div>
      <div className="trade-qty"><b>{unit === null ? 'Sem preço' : m.format(unit * c.quantity)}</b>
        {e ? <div className="stepper"><button type="button" aria-label={`Tirar uma ${name}`} onClick={() => void change([{ entry: e, finish: c.finish, quantity: -1 }])}><Icon name="minus" /></button><output aria-label={`${c.quantity} nesta abertura`}>{c.quantity}</output><button type="button" aria-label={`Mais uma ${name}`} onClick={() => void change([{ entry: e, finish: c.finish, quantity: 1 }])}><Icon name="plus" /></button></div> : <small>{c.quantity}x</small>}</div>
    </li>
  );
}

function PullPicker({ opening: o, change, onClose }: { opening: Opening; change: Change; onClose: () => void }) {
  const { index, ownedIds } = useApp();
  const m = useMoney();
  const { open } = useCardParam();
  const setId = useProductSet(o), own = setId ? index.bySet.get(setId) ?? [] : [];
  const [source, setSource] = useState<'set' | 'all'>(own.length ? 'set' : 'all');
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(PAGE * 2);
  const found = useMemo(() => (source === 'all' && !query.trim() ? [] : applyFilters(source === 'set' ? own : index.entries, { ...NO_FILTERS, query }, ownedIds)), [index, own, source, query, ownedIds]);
  const total = copiesIn(o);
  return (
    <Sheet title="O que saiu?" onClose={onClose} footer={<button type="button" className="btn primary" onClick={onClose}>Pronto{total > 0 && ` (${plural(total, 'carta', 'cartas')})`}</button>}>
      {own.length > 0 && <Segmented label="Mostrar" value={source} options={[['set', index.setById.get(setId!)!.code], ['all', 'Todos os sets']]} onChange={(s) => { setSource(s); setLimit(PAGE * 2); }} />}
      <div className="search"><label><Icon name="search" /><input type="search" placeholder="Nome ou código" aria-label="Buscar carta" value={query} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE * 2); }} /></label></div>
      {found.length ? <div className="picker pool">{found.slice(0, limit).map((e) => {
        const { id } = e.printing, n = copiesIn(o, id), name = nameOf(e), last = o.cards.findLast((c) => c.printingId === id);
        return <article key={id}><button type="button" className="tile-art" aria-label={`Abrir ${name}, ${variantOf(e)}`} onClick={() => open(id)}><CardImage src={imageUrl(index.catalog, e.printing, 'small')} name={e.card.name} code={e.card.code} /></button>
          <small><b>{e.card.numbered ? e.card.code : 'DON!!'}</b> {variantOf(e)}</small><small>{m.priceOf(id)?.text ?? 'Sem preço'}</small>
          <div className="stepper" data-empty={n === 0}>{last && <><button type="button" aria-label={`Tirar uma ${name}`} onClick={() => void change([{ entry: e, finish: last.finish, quantity: -1 }])}><Icon name="minus" /></button><output aria-label={`${n} nesta abertura`}>{n}</output></>}
            <button type="button" aria-label={`Pôr ${name}, ${variantOf(e)}`} onClick={() => void change([{ entry: e, finish: last?.finish ?? null, quantity: 1 }])}><Icon name="plus" /></button></div></article>;
      })}</div> : <Empty title={query.trim() ? 'Nenhuma carta encontrada' : 'Busque a carta que saiu'} />}
      {found.length > limit && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Mostrar mais {Math.min(PAGE, found.length - limit)}</button>}
    </Sheet>
  );
}

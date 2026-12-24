import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { imageUrl, type Entry } from '../domain/catalogIndex';
import { snapshotOf, spareCopies } from '../domain/collection';
import { applyFilters, NO_FILTERS } from '../domain/filters';
import { useApp } from '../data/store';
import { Empty, Segmented } from '../ui/bits';
import { CardGrid } from '../ui/CardGrid';
import { Icon } from '../ui/Icon';
import { plural } from '../ui/labels';
import { ShareSheet } from '../ui/ShareSheet';
import { CollectionNav } from '../ui/Subnav';
import { useCardParam } from '../ui/useCardParam';
import { useMoney } from '../ui/useMoney';

type View = 'all' | 'repeated' | 'trade';

export function CollectionPage() {
  const { index, owned, ownedIds, settings, items } = useApp();
  const { open } = useCardParam();
  const [view, setView] = useState<View>('all');
  const [query, setQuery] = useState('');
  const m = useMoney();
  const [sharing, setSharing] = useState(false);

  const mine = useMemo(() => index.entries.filter((e) => ownedIds.has(e.printing.id)), [index, ownedIds]);
  const spare = (e: Entry) => spareCopies(owned.get(e.printing.id), settings.keepCopies);
  const lists: Record<View, Entry[]> = { all: mine, repeated: mine.filter((e) => owned.get(e.printing.id)!.total > 1), trade: mine.filter((e) => spare(e) > 0) };
  const shown = applyFilters(lists[view], { ...NO_FILTERS, query }, ownedIds);
  const orphans = items.filter((i) => !index.byId.has(i.printingId));
  const copies = items.reduce((n, i) => n + i.quantity, 0);
  const spares = lists.trade.reduce((n, e) => n + spare(e), 0);

  if (!items.length) return (
    <main className="page"><header className="top"><h1>Coleção</h1><CollectionNav /></header>
      <Empty title="Sua coleção está vazia"><p>Marque cartas direto na grade de um set, leia com a câmera ou digite uma lista de códigos.</p>
        <div className="actions"><Link className="btn primary" to="/scanner"><Icon name="scan" />Ler com a câmera</Link><Link className="btn" to="/lote">Digitar códigos</Link><Link className="btn" to="/">Escolher um set</Link></div></Empty>
    </main>
  );
  return (
    <main className="page">
      <header className="top">
        <h1>Coleção</h1>
        <CollectionNav />
        <div className="toolbar"><p className="tally"><b>{plural(copies, 'carta', 'cartas')}</b>, {plural(ownedIds.size, 'impressão diferente', 'impressões diferentes')}</p>
          <button type="button" className="btn" disabled={!shown.length} onClick={() => setSharing(true)}><Icon name="share" />Compartilhar</button></div>
        <Segmented label="Mostrar" value={view} options={[['all', 'Todas'], ['repeated', `Repetidas (${lists.repeated.length})`], ['trade', `Troca (${lists.trade.length})`]]} onChange={setView} />
        <div className="search"><label><Icon name="search" /><input type="search" placeholder="Buscar na coleção" aria-label="Buscar na coleção" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
        <div className="actions"><Link className="btn primary" to="/scanner"><Icon name="scan" />Scanner</Link><Link className="btn" to="/lote"><Icon name="plus" />Em lote</Link></div>
        {view === 'trade' && <p className="hint">{plural(spares, 'cópia sobrando', 'cópias sobrando')}, guardando {settings.keepCopies} de cada. <Link to="/ajustes">Mudar</Link></p>}
      </header>
      {orphans.length > 0 && view === 'all' && <section className="notice"><p>{plural(orphans.length, 'lote está', 'lotes estão')} fora do catálogo atual, mas continuam guardados:</p>
        {orphans.map((o) => <button key={o.id} type="button" className="link" onClick={() => open(o.printingId)}>{o.quantity}x {o.snapshot.code} {o.snapshot.name}</button>)}</section>}
      {shown.length ? <CardGrid entries={shown} /> : <Empty title={query ? 'Nada encontrado na coleção' : view === 'trade' ? 'Nenhuma cópia sobrando para troca' : 'Nenhuma carta repetida'} />}
      {sharing && <ShareSheet title={{ all: 'Minha coleção', repeated: 'Minhas repetidas', trade: 'Disponíveis para troca' }[view]} fileName={{ all: 'colecao', repeated: 'repetidas', trade: 'para-troca' }[view]} onClose={() => setSharing(false)}
        cards={shown.map((e) => ({ id: e.printing.id, snapshot: snapshotOf(e), quantity: view === 'trade' ? spare(e) : owned.get(e.printing.id)!.total, price: m.priceOf(e.printing.id)?.value ?? null, src: imageUrl(index.catalog, e.printing, 'medium') }))
          .sort((a, b) => (b.price ?? 0) - (a.price ?? 0))} />}
    </main>
  );
}

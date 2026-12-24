import { useState } from 'react';
import { Link } from 'react-router';
import { imageUrl } from '../domain/catalogIndex';
import { convert } from '../domain/value';
import { useApp } from '../data/store';
import { Empty, Segmented } from '../ui/bits';
import { CardRow } from '../ui/CardRow';
import { Icon } from '../ui/Icon';
import { plural, PRIORITY, wishTarget } from '../ui/labels';
import { CollectionNav } from '../ui/Subnav';
import { ShareSheet } from '../ui/ShareSheet';
import { useMoney } from '../ui/useMoney';

type Order = 'priority' | 'price' | 'gap';

export function WishlistPage() {
  const { wishlist, hits, pricing, ownedIds, index } = useApp();
  const m = useMoney();
  const [order, setOrder] = useState<Order>('priority');
  const [sharing, setSharing] = useState(false);
  const rows = wishlist.map((w) => {
    const price = m.priceOf(w.printingId);
    const target = w.targetPrice === null ? null : convert(w.targetPrice, w.currency, pricing);
    return { w, price, gap: price && target !== null ? price.value - target : Infinity };
  });
  const byName = (a: (typeof rows)[number], b: (typeof rows)[number]) => a.w.snapshot.code.localeCompare(b.w.snapshot.code);
  rows.sort((a, b) =>
    Number(hits.has(b.w.printingId)) - Number(hits.has(a.w.printingId)) ||
    (order === 'priority' ? a.w.priority - b.w.priority : order === 'price' ? (a.price?.value ?? Infinity) - (b.price?.value ?? Infinity) || 0 : a.gap - b.gap || 0) || byName(a, b));
  const total = rows.reduce((n, r) => n + (r.price?.value ?? 0), 0);
  const unpriced = rows.filter((r) => !r.price).length;

  return (
    <main className="page narrow">
      <header className="top"><h1>Desejos</h1><CollectionNav />
        {rows.length > 0 && <>
          <p className="tally"><b>{plural(rows.length, 'carta', 'cartas')}</b>, {m.format(total)} para comprar tudo{unpriced > 0 && ` (${unpriced} sem preço)`}</p>
          <div className="toolbar"><Segmented label="Ordem" value={order} options={[['priority', 'Prioridade'], ['price', 'Preço'], ['gap', 'Alvo']]} onChange={setOrder} />
            <button type="button" className="btn" onClick={() => setSharing(true)}><Icon name="share" />Compartilhar</button></div></>}
      </header>
      {hits.size > 0 && <p className="notice"><b>{plural(hits.size, 'carta chegou', 'cartas chegaram')} ao preço-alvo.</b></p>}
      {rows.length ? <ul>{rows.map(({ w, price }) => (
        <li key={w.printingId}><CardRow id={w.printingId} snapshot={w.snapshot} value={price?.text ?? 'Sem preço'} sub={hits.has(w.printingId) ? <span className="hit">{wishTarget(w, true)}</span> : wishTarget(w, false)}
          detail={[`Prioridade ${PRIORITY[w.priority].toLowerCase()}`, ownedIds.has(w.printingId) && 'você já tem', w.note].filter(Boolean).join(' · ')} /></li>
      ))}</ul>
        : <Empty title="Nenhum desejo ainda"><p>Abra uma carta e toque em "Quero esta carta". Com um preço-alvo, o app avisa quando ela chegar lá.</p><Link className="btn primary" to="/cartas">Procurar cartas</Link></Empty>}
      {sharing && <ShareSheet title="Lista de desejos" fileName="desejos" onClose={() => setSharing(false)}
        cards={rows.map(({ w, price }) => { const e = index.byId.get(w.printingId); return { id: w.printingId, snapshot: w.snapshot, quantity: 1, price: price?.value ?? null, src: e ? imageUrl(index.catalog, e.printing, 'medium') : null }; })} />}
    </main>
  );
}

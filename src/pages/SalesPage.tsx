import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { imageUrl } from '../domain/catalogIndex';
import { saleResult, salesByDate, saleYears, summarizeSales } from '../domain/sales';
import type { Sale } from '../domain/types';
import { useApp } from '../data/store';
import { Arrow, Empty, Segmented } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { Icon } from '../ui/Icon';
import { date, plural } from '../ui/labels';
import { SaleForm } from '../ui/SaleForm';
import { useMoney } from '../ui/useMoney';

const PAGE = 50;

export function SalesPage() {
  const { sales, pricing } = useApp();
  const m = useMoney();
  const [year, setYear] = useState('all');
  const [limit, setLimit] = useState(PAGE);
  const [editing, setEditing] = useState<Sale | null>(null);
  const years = saleYears(sales);
  const list = useMemo(() => salesByDate(sales).filter((s) => year === 'all' || s.date.startsWith(year)), [sales, year]);
  const t = summarizeSales(list, pricing);
  return (
    <main className="page narrow">
      <header className="top"><div className="crumbs"><Link to="/valor" className="icon-btn" aria-label="Voltar ao valor"><Icon name="back" /></Link><span>Valor</span></div><h1>Vendas</h1></header>
      {!sales.length ? <Empty title="Nenhuma venda ainda"><p>Abra uma carta ou um selado da coleção e toque em "Vender". O item sai da coleção, e o lucro fica registrado aqui.</p><Link className="btn primary" to="/colecao">Ver coleção</Link></Empty> : <>
        {years.length > 1 && <Segmented label="Ano" value={year} options={[['all', 'Todas'], ...years.slice(0, 4).map((y) => [y, y] as const)]} onChange={setYear} />}
        <section className="worth">
          {t.copiesInGain > 0 ? <><p className="worth-total">{m.signed(t.gain)}</p><p className="hint">{t.gain < 0 ? 'de prejuízo' : 'de lucro'}{t.cost > 0 && ` (${m.pct((t.gain / t.cost) * 100)})`}, com as taxas já descontadas.</p></> : <p className="hint">Nenhuma destas vendas tem preço pago, então não há lucro para calcular.</p>}
          <dl className="worth-parts"><div><dt>Recebido</dt><dd>{m.format(t.net)}</dd></div><div><dt>Vendidos</dt><dd>{plural(t.copies, 'item', 'itens')}</dd></div></dl>
          {t.copiesInGain > 0 && t.copiesInGain < t.copies && <p className="hint">{plural(t.copies - t.copiesInGain, 'item vendido', 'itens vendidos')} sem preço pago fora do lucro.</p>}
          {t.unconverted > 0 && <p className="hint">{plural(t.unconverted, 'venda ficou', 'vendas ficaram')} fora da soma por falta de câmbio.</p>}
        </section>
        <section className="block"><ul>{list.slice(0, limit).map((s) => <li key={s.id}><SaleRow sale={s} onOpen={() => setEditing(s)} /></li>)}</ul>
          {list.length > limit && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Mostrar mais {Math.min(PAGE, list.length - limit)}</button>}</section>
        <p className="hint">Cada venda usa o câmbio do dia em que foi registrada, e por isso o lucro em reais não muda depois.</p>
      </>}
      {editing && <SaleForm key={editing.id} sale={editing} onClose={() => setEditing(null)} />}
    </main>
  );
}

function SaleRow({ sale: s, onOpen }: { sale: Sale; onOpen: () => void }) {
  const { index, pricing } = useApp();
  const m = useMoney();
  const r = saleResult(s, pricing);
  const art = useMemo(() => {
    if (s.kind === 'card') { const e = index.byId.get(s.lot.printingId); return e ? imageUrl(index.catalog, e.printing, 'small') : null; }
    const image = index.catalog.sealed?.find((p) => p.id === s.lot.productId)?.imageId;
    return image ? index.catalog.images.small.replace('{id}', image) : null;
  }, [s, index]);
  const what = s.kind === 'card' ? [s.lot.snapshot.code.startsWith('DON') ? 'DON!!' : s.lot.snapshot.code, s.lot.snapshot.label] : [s.lot.snapshot.setCode];
  return (
    <button type="button" className="row" onClick={onOpen}>
      <span className={s.kind === 'card' ? 'row-art' : 'row-art square'}><CardImage src={art} name="" code="" /></span>
      <span className="row-text"><b>{s.lot.snapshot.name}</b><small>{[`${s.lot.quantity}x`, ...what].filter(Boolean).join(' · ')}</small><small>{[date(s.date), s.note].filter(Boolean).join(' · ')}</small></span>
      <span className="row-value"><b>{r ? m.format(r.net) : 'Sem câmbio'}</b>{r && <small>{r.gain === null ? 'sem custo' : <><Arrow v={r.gain} />{m.signed(r.gain)}</>}</small>}</span>
    </button>
  );
}

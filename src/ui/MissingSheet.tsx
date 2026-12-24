import { useMemo, useState } from 'react';
import { snapshotOf } from '../domain/collection';
import type { Completion } from '../domain/completion';
import { missingText, type Mode, type Progress } from '../domain/progress';
import type { CardSet } from '../domain/types';
import { repo, useApp } from '../data/store';
import { Segmented, toast } from './bits';
import { CardRow } from './CardRow';
import { Icon } from './Icon';
import { date, plural } from './labels';
import { Sheet } from './Sheet';
import { TextSheet } from './TextSheet';
import { useMoney } from './useMoney';

const PAGE = 60;

/** O que falta num set, quanto custa e o que fazer com isso. */
export function MissingSheet({ set, mode, progress: p, completion: c, onClose }: { set: CardSet; mode: Mode; progress: Progress; completion: Completion; onClose: () => void }) {
  const { wishlist, pricing, stored } = useApp();
  const m = useMoney();
  const [order, setOrder] = useState<'cheap' | 'dear'>('cheap');
  const [limit, setLimit] = useState(PAGE);
  const [listing, setListing] = useState(false);
  const note = `Para completar ${set.code}`;
  const rows = useMemo(() => (order === 'cheap' ? c.rows : [...c.rows.filter((r) => r.unit !== null).reverse(), ...c.rows.filter((r) => r.unit === null)]), [c, order]);
  const wished = new Map(wishlist.map((w) => [w.printingId, w]));
  const toWish = c.rows.filter((r) => !wished.has(r.entry.printing.id));
  // Só o que este botão pôs, e que continua como ele deixou: um desejo com alvo ou anotação sua não é removido em bloco.
  const mine = c.rows.flatMap((r) => { const w = wished.get(r.entry.printing.id); return w?.note === note && w.targetPrice === null ? [w.printingId] : []; });
  const wish = async () => {
    const createdAt = new Date().toISOString();
    await repo.addWishes(toWish.map((r) => ({ printingId: r.entry.printing.id, snapshot: snapshotOf(r.entry), priority: 2, targetPrice: null, currency: pricing.currency, note, createdAt })));
    toast(plural(toWish.length, 'carta posta nos desejos', 'cartas postas nos desejos'));
  };
  const unwish = async () => { await repo.removeWishes(mine); toast(plural(mine.length, 'carta tirada dos desejos', 'cartas tiradas dos desejos')); };
  const done = p.missing.length === 0;
  return (
    <Sheet title={`O que falta em ${set.code}`} onClose={onClose} footer={!done && <>
      {toWish.length > 0 ? <button type="button" className="btn primary" onClick={() => void wish()}><Icon name="heart" />Pôr {toWish.length === c.rows.length && toWish.length > 1 ? `as ${toWish.length}` : toWish.length} nos desejos</button>
        : mine.length > 0 ? <button type="button" className="btn" onClick={() => void unwish()}><Icon name="heart" />Tirar {mine.length} dos desejos</button> : <button type="button" className="btn" disabled><Icon name="heart" />Já nos desejos</button>}
      <button type="button" className="btn" onClick={() => setListing(true)}><Icon name="list" />Em texto</button></>}>
      {done ? <p className="notice"><b>{mode === 'basic' ? 'Set básico' : 'Master set'} completo: {p.total} de {p.total}.</b></p> : <>
        <div className="worth"><p className="worth-total">{c.unpriced === c.rows.length ? 'Sem preço' : m.format(c.cost)}</p>
          <p>Faltam {p.missing.length} de {p.total} para o {mode === 'basic' ? 'set básico' : 'master set'}.</p>
          {c.heavy && <p className="hint">As {c.heavy.count} mais caras somam {m.format(c.heavy.cost)}. Sem elas, o resto sai por {m.format(c.cost - c.heavy.cost)}.</p>}
          <p className="hint">{mode === 'basic' ? 'Uma cópia de cada, pela variante mais barata do set.' : 'Uma cópia de cada impressão.'}{c.unpriced > 0 && ` ${plural(c.unpriced, 'carta sem preço ficou', 'cartas sem preço ficaram')} de fora da soma.`} {stored.prices.source}, {date(stored.prices.updatedAt)}. Sem frete nem impostos.</p></div>
        <Segmented label="Ordem" value={order} options={[['cheap', 'Mais baratas'], ['dear', 'Mais caras']]} onChange={setOrder} />
        <ul>{rows.slice(0, limit).map(({ entry: e, unit }) => <li key={e.printing.id}><CardRow id={e.printing.id} value={unit === null ? 'Sem preço' : m.format(unit)} sub={wished.has(e.printing.id) && 'nos desejos'} /></li>)}</ul>
        {rows.length > limit && <button type="button" className="btn" onClick={() => setLimit(limit + PAGE)}>Mostrar mais {Math.min(PAGE, rows.length - limit)}</button>}
      </>}
      {listing && <TextSheet title="Lista em texto" fileName={`faltam-${set.code}.txt`} text={missingText(set, p, mode)} onClose={() => setListing(false)} />}
    </Sheet>
  );
}

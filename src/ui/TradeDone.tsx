import { useMemo, useState } from 'react';
import type { TradeUndo } from '../data/collectionRepo';
import { localDate, repo, useApp } from '../data/store';
import { cardLine } from '../domain/progress';
import { copiesOf, lineValue, outgoing, taken, type Trade } from '../domain/trade';
import { Icon } from './Icon';
import { lotSummary } from './LotForm';
import { plural } from './labels';
import { Sheet } from './Sheet';

/** Confere e grava a troca na coleção. O que sai de lotes diferentes é escolhido aqui. */
export function TradeDone({ trade, onDone, onClose }: { trade: Trade; onDone: (undo: TradeUndo) => void; onClose: () => void }) {
  const { index, owned, pricing, wishlist } = useApp();
  // Fixo enquanto o painel está aberto: gravar a troca muda a coleção, e a lista não pode mudar sob o dedo.
  const [rows, setRows] = useState(() => outgoing(trade.give, owned));
  const wished = useMemo(() => { const w = new Set(wishlist.map((x) => x.printingId)); return [...new Set(trade.get.lines.map((l) => l.id))].filter((id) => w.has(id)); }, [wishlist, trade]);
  const [unwish, setUnwish] = useState(true);
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = rows.filter((r) => r.have < r.need), open = rows.filter((r) => r.have >= r.need && taken(r.take) !== r.need);
  const unpriced = trade.get.lines.filter((l) => lineValue(pricing, l) === null).length;
  const name = (id: string) => { const e = index.byId.get(id)!; return `${cardLine(e)}, ${e.set.code}`; };
  const step = (id: string, lot: string, by: number) => setRows((all) => all.map((r) => (r.id === id ? { ...r, take: { ...r.take, [lot]: (r.take[lot] ?? 0) + by } } : r)));

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onDone(await repo.applyTrade({
        take: rows.flatMap((r) => Object.entries(r.take).flatMap(([lotId, quantity]) => (quantity > 0 ? [{ lotId, quantity }] : []))),
        add: trade.get.lines.map((l) => {
          const value = paid ? lineValue(pricing, l) : null;
          return { entry: index.byId.get(l.id)!, details: { quantity: l.quantity, finish: l.finish, language: l.language, ...(value !== null && { pricePaid: Math.round(value * 100) / 100, currency: pricing.currency, acquiredAt: localDate() }) } };
        }),
        unwish: unwish ? wished : [],
      }));
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível gravar.'); setBusy(false); }
  };

  return (
    <Sheet title="Registrar troca" onClose={onClose} footer={<><button type="button" className="btn primary" disabled={busy || short.length > 0 || open.length > 0} onClick={() => void save()}>Atualizar a coleção</button><button type="button" className="btn" onClick={onClose}>Cancelar</button></>}>
      {rows.length > 0 && <section><h3>Sai da coleção: {plural(copiesOf(trade.give), 'carta', 'cartas')}</h3>
        <ul className="done-rows">{rows.map((r) => <li key={r.id}><p><b>{r.need}x</b> {name(r.id)}</p>
          {r.have < r.need ? <p className="error">{r.have ? `Você só tem ${r.have}.` : 'Você não tem esta carta.'} Ajuste a quantidade na troca.</p>
            : r.choice && <><p className={taken(r.take) === r.need ? 'hint' : 'lack'}>{taken(r.take) === r.need ? 'De qual lote saem? Confira a sugestão.' : `Escolhidas ${taken(r.take)} de ${r.need}`}</p>
              <ul className="done-lots">{r.lots.map((l) => { const n = r.take[l.id] ?? 0, text = lotSummary(l); return <li key={l.id}><span>{l.quantity}x {text}</span>
                <div className="stepper"><button type="button" disabled={n <= 0} aria-label={`Tirar menos de ${text}`} onClick={() => step(r.id, l.id, -1)}><Icon name="minus" /></button><output aria-label={`${n} deste lote`}>{n}</output><button type="button" disabled={n >= l.quantity || taken(r.take) >= r.need} aria-label={`Tirar mais de ${text}`} onClick={() => step(r.id, l.id, 1)}><Icon name="plus" /></button></div></li>; })}</ul></>}</li>)}</ul></section>}
      {trade.get.lines.length > 0 && <section><h3>Entra na coleção: {plural(copiesOf(trade.get), 'carta', 'cartas')}</h3>
        <ul className="done-rows">{trade.get.lines.map((l, i) => <li key={i}><p><b>{l.quantity}x</b> {name(l.id)}{l.finish === 'foil' && ', foil'}</p></li>)}</ul>
        <label className="check"><input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} />Guardar o valor da troca como preço pago</label>
        {paid && unpriced > 0 && <p className="hint">{plural(unpriced, 'carta sem preço entra', 'cartas sem preço entram')} sem preço pago. Para guardar, use "Combinar valor" na troca.</p>}
        {wished.length > 0 && <label className="check"><input type="checkbox" checked={unwish} onChange={(e) => setUnwish(e.target.checked)} />Tirar dos desejos o que recebi</label>}</section>}
      {(trade.give.cashBrl || trade.get.cashBrl) && <p className="hint">O dinheiro da troca não é registrado na coleção.</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </Sheet>
  );
}

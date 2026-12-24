import { useState, type FormEvent } from 'react';
import { formatMoney, parseDecimal } from '../domain/money';
import { saleResult } from '../domain/sales';
import type { CollectionItem, Currency, Sale, SaleTerms, SealedItem } from '../domain/types';
import { isIsoDate, isQuantity } from '../domain/validate';
import { localDate, repo, useApp } from '../data/store';
import { toast } from './bits';
import { plural } from './labels';
import { lotSummary } from './LotForm';
import { Sheet } from './Sheet';
import { useMoney } from './useMoney';

type Lots = { kind: 'card'; lots: CollectionItem[] } | { kind: 'sealed'; lots: SealedItem[] };
export const sealedSummary = (l: SealedItem) => [l.pricePaid !== null && `${formatMoney(l.pricePaid, l.currency)} cada`, l.location].filter(Boolean).join(' · ');
const text = (n: number) => String(n).replace('.', ',');

/** Registra uma venda, ou corrige uma já registrada (`sale`). */
export function SaleForm({ from, sale, onClose, onSold = onClose }: ({ from: Lots; sale?: undefined } | { from?: undefined; sale: Sale }) & { onClose: () => void; onSold?: () => void }) {
  const { pricing } = useApp();
  const m = useMoney();
  // Fixos enquanto o painel está aberto: registrar a venda muda a coleção.
  const [lots] = useState<(CollectionItem | SealedItem)[]>(() => from?.lots ?? [sale!.lot]);
  const [lotId, setLotId] = useState(lots[0]!.id);
  const [f, setF] = useState({ quantity: String(sale?.lot.quantity ?? 1), price: sale ? text(sale.price) : '', currency: sale?.currency ?? pricing.currency, fees: sale?.fees ? text(sale.fees) : '', date: sale?.date ?? localDate(), note: sale?.note ?? '' });
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const set = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setError(null); };
  const kind = from?.kind ?? sale!.kind;
  const lot = lots.find((l) => l.id === lotId)!;
  const quantity = Number(f.quantity), price = parseDecimal(f.price), fees = f.fees.trim() ? parseDecimal(f.fees) : 0;
  const good = isQuantity(quantity) && (!!sale || quantity <= lot.quantity);
  const usdBrl = sale ? sale.usdBrl : pricing.rate;
  const result = good && price !== null && fees !== null ? saleResult({ price, fees, currency: f.currency, usdBrl, lot: { ...lot, quantity } }, pricing) : null;
  const market = m.priceOf('printingId' in lot ? lot.printingId : lot.productId, 'finish' in lot ? lot.finish : null);
  const plain = kind === 'card' && !('grading' in lot && (lot.grading || lot.language !== 'EN'));

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!good) return setError(`Use uma quantidade entre 1 e ${lot.quantity}.`);
    if (price === null) return setError(f.price.trim() ? 'Preço não reconhecido. Use o formato 12,50.' : 'Informe por quanto vendeu cada cópia.');
    if (fees === null) return setError('Taxas não reconhecidas. Use o formato 12,50.');
    if (!isIsoDate(f.date)) return setError('Escolha a data da venda.');
    const terms: SaleTerms = { price, currency: f.currency, fees, date: f.date, note: f.note.trim() };
    try {
      if (sale) await repo.editSale(sale.id, terms); else await repo.sell(kind, lotId, quantity, terms, pricing.rate);
    } catch (x) { return setError(x instanceof Error ? x.message : 'Não foi possível gravar.'); }
    toast(sale ? 'Venda atualizada' : 'Venda registrada');
    onSold();
  };
  return (
    <Sheet title={sale ? 'Editar venda' : 'Registrar venda'} onClose={onClose}>
      <p><b>{'code' in lot.snapshot ? `${lot.snapshot.code.startsWith('DON') ? '' : `${lot.snapshot.code} `}${lot.snapshot.name}` : lot.snapshot.name}</b>{sale && <><br />{plural(sale.lot.quantity, 'cópia vendida', 'cópias vendidas')}</>}</p>
      <form className="lot-editor" onSubmit={(e) => void submit(e)} noValidate>
        {lots.length > 1 && <fieldset className="pick-lot"><legend>De qual lote?</legend>{lots.map((l) => <label key={l.id} className="check"><input type="radio" name="lote" checked={l.id === lotId} onChange={() => { setLotId(l.id); setError(null); }} />{l.quantity}x {'condition' in l ? lotSummary(l) : sealedSummary(l)}</label>)}</fieldset>}
        <div className="form">
          {!sale && <label>Quantidade<input type="number" inputMode="numeric" min={1} max={lot.quantity} value={f.quantity} onChange={(e) => set({ quantity: e.target.value })} /><small className="hint">Você tem {lot.quantity}{lots.length > 1 && ' neste lote'}</small></label>}
          <label>Data da venda<input type="date" value={f.date} max={localDate()} onChange={(e) => set({ date: e.target.value })} />{!sale && <small className="hint">&nbsp;</small>}</label>
          <label className="wide">Vendida por, cada cópia<span className="joined"><select aria-label="Moeda" value={f.currency} onChange={(e) => set({ currency: e.target.value as Currency })}><option value="BRL">R$</option><option value="USD">US$</option></select><input inputMode="decimal" placeholder="0,00" value={f.price} onChange={(e) => set({ price: e.target.value })} /></span>
            {market && (plain || kind === 'sealed') && <small className="hint">{market.source === 'manual' ? 'Preço informado por você' : 'Preço de mercado'}: {market.text}</small>}</label>
          <label className="wide">Taxas e frete que você pagou, no total<input inputMode="decimal" placeholder="0,00" value={f.fees} onChange={(e) => set({ fees: e.target.value })} /></label>
          <label className="wide">Observação<textarea rows={2} placeholder="Ex.: loja, comprador" value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
        </div>
        {result && <p className="sale-result" role="status">Você recebe <b>{m.format(result.net)}</b>. {result.gain === null ? <span className="hint">Sem preço pago neste lote, o lucro não é calculado.</span> : <>{result.gain < 0 ? 'Prejuízo' : 'Lucro'}: <b>{m.signed(result.gain)}</b>{result.cost! > 0 && ` (${m.pct((result.gain / result.cost!) * 100)})`}.</>}</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button type="submit" className="btn primary">{sale ? 'Salvar alterações' : 'Registrar venda'}</button><button type="button" className="btn" onClick={onClose}>Cancelar</button>
          {sale && <button type="button" className="btn danger" onClick={() => (confirming ? void repo.undoSale(sale.id).then(() => { toast('Venda desfeita'); onClose(); }) : setConfirming(true))}>{confirming ? 'Confirmar' : 'Desfazer venda'}</button>}</div>
        {confirming && <p className="hint">A venda some do registro e {kind === 'card' ? 'as cartas voltam' : 'os produtos voltam'} para a coleção.</p>}
      </form>
    </Sheet>
  );
}

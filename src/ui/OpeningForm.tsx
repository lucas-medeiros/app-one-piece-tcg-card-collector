import { useState, type FormEvent } from 'react';
import { parseDecimal } from '../domain/money';
import type { Currency, Opening, OpeningTerms, SealedItem, SealedProduct } from '../domain/types';
import { isIsoDate, isQuantity } from '../domain/validate';
import { localDate, repo, useApp } from '../data/store';
import { toast } from './bits';
import { plural } from './labels';
import { sealedSummary } from './SaleForm';
import { Sheet } from './Sheet';
import { queueOf } from './useOpening';

const text = (n: number | null) => (n === null ? '' : String(n).replace('.', ','));

/** Registra uma abertura, ou corrige os dados de uma já registrada (`opening`). */
export function OpeningForm({ product, setCode, lots: given = [], opening, onClose, onSaved, onRemoved }: {
  product: Pick<SealedProduct, 'id' | 'name'>; setCode: string; lots?: SealedItem[]; opening?: Opening; onClose: () => void; onSaved: (id: string) => void; onRemoved?: () => void;
}) {
  const { pricing } = useApp();
  // Fixos enquanto o painel está aberto: registrar a abertura muda os selados.
  const [lots] = useState(given);
  const [lotId, setLotId] = useState<string | null>(lots[0]?.id ?? null);
  const start = opening ?? lots[0];
  const [f, setF] = useState({ quantity: '1', paid: text(start?.pricePaid ?? null), currency: start?.pricePaid != null ? start.currency : ('BRL' as Currency), date: opening?.date ?? localDate(), note: opening?.note ?? '' });
  const [collect, setCollect] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);
  const [undo, setUndo] = useState({ cards: false, sealed: !!opening?.sealed && !opening.cards.length });
  const set = (patch: Partial<typeof f>) => { setF((x) => ({ ...x, ...patch })); setError(null); };
  const lot = lots.find((l) => l.id === lotId);
  const pick = (id: string | null) => {
    const l = lots.find((x) => x.id === id);
    setLotId(id);
    set({ paid: text(l?.pricePaid ?? null), currency: l?.pricePaid != null ? l.currency : f.currency });
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const quantity = Number(f.quantity), pricePaid = f.paid.trim() ? parseDecimal(f.paid) : null;
    if (!opening && (!isQuantity(quantity) || (lot && quantity > lot.quantity))) return setError(`Use uma quantidade entre 1 e ${lot?.quantity ?? 9999}.`);
    if (f.paid.trim() && pricePaid === null) return setError('Preço pago não reconhecido. Use o formato 12,50.');
    if (!isIsoDate(f.date)) return setError('Escolha a data da abertura.');
    const terms: OpeningTerms = { pricePaid, currency: f.currency, date: f.date, note: f.note.trim() };
    try {
      if (opening) { await repo.editOpening(opening.id, terms); toast('Abertura atualizada'); onSaved(opening.id); }
      else onSaved((await repo.openSealed({ productId: product.id, snapshot: { name: product.name, setCode }, quantity, collect }, terms, pricing.rate, lotId)).id);
    } catch (x) { setError(x instanceof Error ? x.message : 'Não foi possível gravar.'); }
  };
  const remove = async () => {
    const left = await repo.removeOpening(opening!.id, undo);
    localStorage.removeItem(queueOf(opening!.id));
    toast(left ? `Abertura excluída. ${plural(left, 'cópia continua', 'cópias continuam')} na coleção, com detalhes seus.` : 'Abertura excluída');
    onRemoved?.();
  };
  return (
    <Sheet title={opening ? 'Editar abertura' : 'Registrar abertura'} onClose={onClose}>
      <p><b>{product.name}</b>{opening && <><br />{plural(opening.quantity, 'unidade aberta', 'unidades abertas')}</>}</p>
      <form className="lot-editor" onSubmit={(e) => void submit(e)} noValidate>
        {!opening && lots.length > 0 && <fieldset className="pick-lot"><legend>De onde saiu?</legend>
          {lots.map((l) => <label key={l.id} className="check"><input type="radio" name="origem" checked={l.id === lotId} onChange={() => pick(l.id)} />{['Dos meus selados: ' + l.quantity + 'x', sealedSummary(l)].filter(Boolean).join(' · ')}</label>)}
          <label className="check"><input type="radio" name="origem" checked={lotId === null} onChange={() => pick(null)} />De outra compra, fora dos selados</label></fieldset>}
        <div className="form">
          {!opening && <label>Unidades abertas<input type="number" inputMode="numeric" min={1} max={lot?.quantity ?? 9999} value={f.quantity} onChange={(e) => set({ quantity: e.target.value })} /></label>}
          <label>Data<input type="date" value={f.date} max={localDate()} onChange={(e) => set({ date: e.target.value })} /></label>
          <label className="wide">Preço pago por unidade<span className="joined"><select aria-label="Moeda" value={f.currency} onChange={(e) => set({ currency: e.target.value as Currency })}><option value="BRL">R$</option><option value="USD">US$</option></select><input inputMode="decimal" placeholder="0,00" value={f.paid} onChange={(e) => set({ paid: e.target.value })} /></span>
            <small className="hint">Sem ele, não dá para dizer se valeu o preço.</small></label>
          <label className="wide">Observação<textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
        </div>
        {!opening && <><label className="check"><input type="checkbox" checked={collect} onChange={(e) => setCollect(e.target.checked)} />Pôr na coleção as cartas que eu anotar</label>
          {!collect && <p className="hint">Use assim se você já cadastrou essas cartas. A abertura só guarda a lista.</p>}</>}
        {error && <p className="error" role="alert">{error}</p>}
        {!removing && <div className="actions"><button type="submit" className="btn primary">{opening ? 'Salvar alterações' : 'Começar'}</button><button type="button" className="btn" onClick={onClose}>Cancelar</button>
          {opening && <button type="button" className="btn danger" onClick={() => setRemoving(true)}>Excluir</button>}</div>}
        {removing && <div className="remove-opening" role="group" aria-label="Excluir abertura"><p><b>Excluir esta abertura?</b></p>
          {opening!.sealed && <label className="check"><input type="checkbox" checked={undo.sealed} onChange={(e) => setUndo({ ...undo, sealed: e.target.checked })} />Devolver o produto aos selados</label>}
          {opening!.collect && opening!.cards.length > 0 && <label className="check"><input type="checkbox" checked={undo.cards} onChange={(e) => setUndo({ ...undo, cards: e.target.checked })} />Tirar da coleção as cartas que ela pôs</label>}
          <div className="actions"><button type="button" className="btn danger" onClick={() => void remove()}>Confirmar exclusão</button><button type="button" className="btn" onClick={() => setRemoving(false)}>Manter</button></div></div>}
      </form>
    </Sheet>
  );
}

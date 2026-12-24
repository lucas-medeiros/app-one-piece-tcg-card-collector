import { useState, type FormEvent } from 'react';
import { snapshotOf } from '../domain/collection';
import type { Entry } from '../domain/catalogIndex';
import { parseDecimal } from '../domain/money';
import type { Currency, Priority } from '../domain/types';
import { repo, useApp } from '../data/store';
import { Segmented, toast } from './bits';
import { PRIORITY } from './labels';

export function WishForm({ entry, onDone }: { entry: Entry; onDone: () => void }) {
  const { wishlist, pricing } = useApp();
  const old = wishlist.find((w) => w.printingId === entry.printing.id);
  const [priority, setPriority] = useState<Priority>(old?.priority ?? 2);
  const [target, setTarget] = useState(old?.targetPrice != null ? String(old.targetPrice).replace('.', ',') : '');
  const [currency, setCurrency] = useState<Currency>(old?.currency ?? pricing.currency);
  const [note, setNote] = useState(old?.note ?? '');
  const [error, setError] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    const targetPrice = target.trim() ? parseDecimal(target) : null;
    if (target.trim() && targetPrice === null) return setError(true);
    await repo.saveWish({ printingId: entry.printing.id, snapshot: snapshotOf(entry), priority, targetPrice, currency, note: note.trim(), createdAt: old?.createdAt ?? new Date().toISOString() });
    toast(old ? 'Desejo atualizado' : 'Adicionada aos desejos');
    onDone();
  };
  return (
    <form className="lot-editor" onSubmit={(e) => void save(e)} noValidate>
      <div className="form">
        <div className="wide field"><span>Prioridade</span><Segmented label="Prioridade" value={String(priority)} options={[['1', PRIORITY[1]], ['2', PRIORITY[2]], ['3', PRIORITY[3]]]} onChange={(v) => setPriority(Number(v) as Priority)} /></div>
        <label className="wide">Preço-alvo<span className="joined"><select aria-label="Moeda do alvo" value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}><option value="BRL">R$</option><option value="USD">US$</option></select>
          <input inputMode="decimal" placeholder="Opcional" value={target} aria-invalid={error} onChange={(e) => { setTarget(e.target.value); setError(false); }} /></span></label>
        <label className="wide">Observação<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
        {error && <p className="error wide" role="alert">Preço-alvo não reconhecido. Use o formato 12,50.</p>}
      </div>
      <p className="hint">O app avisa quando o preço de mercado chegar ao alvo.</p>
      <div className="actions">
        <button type="submit" className="btn primary">Salvar</button><button type="button" className="btn" onClick={onDone}>Cancelar</button>
        {old && <button type="button" className="btn danger" onClick={() => void repo.removeWish(entry.printing.id).then(() => { toast('Tirada dos desejos'); onDone(); })}>Tirar dos desejos</button>}
      </div>
    </form>
  );
}

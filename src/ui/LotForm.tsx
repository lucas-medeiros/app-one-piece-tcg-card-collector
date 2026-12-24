import { useState, type FormEvent } from 'react';
import { PLAIN, type ItemDetails } from '../domain/collection';
import { formatMoney, parseDecimal } from '../domain/money';
import { CONDITIONS, GRADERS, type Finish, type Grader } from '../domain/types';
import { isGrade, isQuantity } from '../domain/validate';
import { CONDITION } from './labels';

/** Campos de um lote. `batch` esconde a quantidade: no cadastro em lote ela vem de cada linha. */
export function useLotForm(initial: ItemDetails = PLAIN, batch = false) {
  const [f, setF] = useState(() => ({
    ...initial, quantity: String(initial.quantity), pricePaid: initial.pricePaid === null ? '' : String(initial.pricePaid).replace('.', ','),
    company: initial.grading?.company ?? ('' as Grader | ''), grade: String(initial.grading?.grade ?? 10), finish: initial.finish ?? ('' as Finish | ''), acquiredAt: initial.acquiredAt ?? '', valueBrl: initial.valueBrl === null ? '' : String(initial.valueBrl).replace('.', ','),
  }));
  const [error, setError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));

  const read = (): ItemDetails | null => {
    const quantity = Number(f.quantity), grade = Number(f.grade), price = f.pricePaid.trim() ? parseDecimal(f.pricePaid) : null, worth = f.valueBrl.trim() ? parseDecimal(f.valueBrl) : null;
    const problem = !batch && !isQuantity(quantity) ? 'Use uma quantidade entre 1 e 9999.'
      : f.pricePaid.trim() && price === null ? 'Preço pago não reconhecido. Use o formato 12,50.'
      : f.valueBrl.trim() && worth === null ? 'Valor atual não reconhecido. Use o formato 12,50.'
      : f.company && !isGrade(grade) ? 'A nota vai de 1 a 10, de meio em meio ponto.' : null;
    setError(problem);
    if (problem) return null;
    return {
      quantity: batch ? 1 : quantity, language: f.language, condition: f.condition, finish: f.finish || null, grading: f.company ? { company: f.company, grade } : null,
      pricePaid: price, currency: price === null ? PLAIN.currency : f.currency, acquiredAt: f.acquiredAt || null, valueBrl: worth, location: f.location.trim(), note: f.note.trim(),
    };
  };

  const fields = (finishes: Finish[], places: string[]) => (
    <div className="form">
      {!batch && <label>Quantidade<input type="number" inputMode="numeric" min={1} max={9999} value={f.quantity} onChange={(e) => set('quantity', e.target.value)} /></label>}
      <label>Condição<select value={f.condition} onChange={(e) => set('condition', e.target.value as typeof f.condition)}>{CONDITIONS.map((c) => <option key={c} value={c}>{c}: {CONDITION[c]}</option>)}</select></label>
      <label>Idioma<select value={f.language} onChange={(e) => set('language', e.target.value as typeof f.language)}><option value="EN">Inglês</option><option value="JP">Japonês</option></select></label>
      {(finishes.length > 1 || f.finish) && <label>Acabamento<select value={f.finish} onChange={(e) => set('finish', e.target.value as Finish | '')}><option value="">Não informado</option><option value="normal">Normal</option><option value="foil">Foil</option></select></label>}
      <label>Graduação<select value={f.company} onChange={(e) => set('company', e.target.value as Grader | '')}><option value="">Sem graduação</option>{GRADERS.map((g) => <option key={g}>{g}</option>)}</select></label>
      {f.company && <label>Nota<input type="number" inputMode="decimal" min={1} max={10} step={0.5} value={f.grade} onChange={(e) => set('grade', e.target.value)} /></label>}
      <label>Preço pago por cópia<span className="joined"><select aria-label="Moeda" value={f.currency} onChange={(e) => set('currency', e.target.value as typeof f.currency)}><option value="BRL">R$</option><option value="USD">US$</option></select><input inputMode="decimal" placeholder="0,00" value={f.pricePaid} onChange={(e) => set('pricePaid', e.target.value)} /></span></label>
      <label>Data da compra<input type="date" value={f.acquiredAt} onChange={(e) => set('acquiredAt', e.target.value)} /></label>
      {(f.company || f.language === 'JP' || f.valueBrl) && <label className="wide">Valor atual por cópia, em reais<input inputMode="decimal" placeholder="Opcional" value={f.valueBrl} onChange={(e) => set('valueBrl', e.target.value)} />
        <small className="hint">{f.language === 'JP' ? 'A fonte só tem preços da versão em inglês. Sem este valor, a carta fica fora do total.' : 'A fonte não tem preço por nota. Sem este valor, conta o preço da carta sem graduação.'}</small></label>}
      <label className="wide">Onde está guardada<input list="locais" placeholder="Ex.: Pasta azul, página 3" value={f.location} onChange={(e) => set('location', e.target.value)} /><datalist id="locais">{places.map((p) => <option key={p} value={p} />)}</datalist></label>
      <label className="wide">Observação<textarea rows={2} value={f.note} onChange={(e) => set('note', e.target.value)} /></label>
      {error && <p className="error wide" role="alert">{error}</p>}
    </div>
  );
  return { fields, read };
}

export function LotEditor({ initial, finishes, places, onSave, onCancel, onDelete }: {
  initial?: ItemDetails; finishes: Finish[]; places: string[]; onSave: (d: ItemDetails) => void; onCancel: () => void; onDelete?: () => void;
}) {
  const { fields, read } = useLotForm(initial);
  const [confirming, setConfirming] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const d = read();
    if (d) onSave(d);
  };
  return (
    <form onSubmit={submit} className="lot-editor" noValidate>
      {fields(finishes, places)}
      <div className="actions">
        <button type="submit" className="btn primary">{initial ? 'Salvar alterações' : 'Adicionar cópias'}</button>
        <button type="button" className="btn" onClick={onCancel}>Cancelar</button>
        {onDelete && <button type="button" className="btn danger" onClick={() => (confirming ? onDelete() : setConfirming(true))}>{confirming ? 'Confirmar exclusão' : 'Excluir lote'}</button>}
      </div>
    </form>
  );
}

export function lotSummary(d: ItemDetails): string {
  return [
    d.condition, d.language === 'JP' && 'Japonês', d.finish === 'foil' ? 'Foil' : d.finish === 'normal' && 'Normal', d.grading && `${d.grading.company} ${String(d.grading.grade).replace('.', ',')}`,
    d.pricePaid !== null && `${formatMoney(d.pricePaid, d.currency)} cada`, d.valueBrl !== null && `vale ${formatMoney(d.valueBrl, 'BRL')}`, d.acquiredAt && d.acquiredAt.split('-').reverse().join('/'), d.location,
  ].filter(Boolean).join(' · ');
}

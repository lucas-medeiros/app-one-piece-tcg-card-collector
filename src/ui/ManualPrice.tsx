import { useState, type FormEvent } from 'react';
import { parseDecimal } from '../domain/money';
import { repo, useApp } from '../data/store';
import { toast } from './bits';

/** Troca o preço de mercado por um valor em reais, para uma carta ou produto. */
export function ManualPrice({ id }: { id: string }) {
  const { pricing } = useApp();
  const current = pricing.manual.get(id);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const v = parseDecimal(text);
    if (v === null) return setError(true);
    await repo.setManual(id, v);
    setOpen(false);
    toast('Preço informado salvo');
  };
  if (!open) return (
    <p className="actions">
      <button type="button" className="link" onClick={() => { setText(current === undefined ? '' : String(current).replace('.', ',')); setError(false); setOpen(true); }}>{current === undefined ? 'Informar preço em reais' : 'Mudar preço informado'}</button>
      {current !== undefined && <button type="button" className="link" onClick={() => void repo.setManual(id, null).then(() => toast('De volta ao preço de mercado'))}>Usar preço de mercado</button>}
    </p>
  );
  return (
    <form className="inline-form" onSubmit={(e) => void submit(e)} noValidate>
      <label>Preço em reais<input autoFocus inputMode="decimal" placeholder="0,00" value={text} aria-invalid={error} onChange={(e) => { setText(e.target.value); setError(false); }} /></label>
      <button type="submit" className="btn primary">Salvar</button><button type="button" className="btn" onClick={() => setOpen(false)}>Cancelar</button>
      {error && <p className="error" role="alert">Preço não reconhecido. Use o formato 12,50.</p>}
    </form>
  );
}

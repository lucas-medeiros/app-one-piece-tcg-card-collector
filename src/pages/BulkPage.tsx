import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { parseBulk } from '../domain/bulk';
import { defaultPrinting, imageUrl } from '../domain/catalogIndex';
import { repo, useApp } from '../data/store';
import { toast } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { usePlaces } from '../ui/CardSheet';
import { Icon } from '../ui/Icon';
import { plural, VARIANT } from '../ui/labels';
import { useLotForm } from '../ui/LotForm';
import { useOpeningTarget } from '../ui/useOpening';

export function BulkPage() {
  const { index } = useApp();
  const navigate = useNavigate();
  const places = usePlaces();
  const target = useOpeningTarget();
  const [text, setText] = useState('');
  /** Variante escolhida por código: vale para a linha mesmo que o texto acima mude de ordem. */
  const [picked, setPicked] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const form = useLotForm(undefined, true);

  const rows = useMemo(() => parseBulk(text).map((l, i) => {
    const options = l.code ? index.byCode.get(l.code) ?? [] : [];
    const key = `${l.code}#${parseBulk(text).slice(0, i).filter((x) => x.code === l.code).length}`;
    const entry = options.find((o) => o.printing.id === picked[key]) ?? defaultPrinting(target?.likely(options) ?? options);
    return { ...l, key, options, entry, error: l.error ?? (entry ? null : 'Código não existe no catálogo') };
  }), [text, index, picked, target]);
  const good = rows.flatMap((r) => (!r.error && r.entry ? [{ entry: r.entry, quantity: r.quantity }] : []));
  const total = good.reduce((n, r) => n + r.quantity, 0);
  const bad = rows.length - good.length;

  const save = async () => {
    const details = form.read();
    if (!details || saving) return;
    setSaving(true);
    try {
      const { quantity: _, ...rest } = details;
      if (target) await target.add(good); else await repo.addMany(good, rest);
      toast(`${plural(total, 'carta adicionada', 'cartas adicionadas')}`);
      if (bad) { setText(rows.filter((r) => r.error).map((r) => r.raw).join('\n')); setPicked({}); }
      else void navigate(target?.path ?? '/colecao');
    } finally { setSaving(false); }
  };

  return (
    <main className="page narrow">
      <header className="top"><div className="crumbs"><Link to={target?.path ?? '/colecao'} className="icon-btn" aria-label={target ? 'Voltar à abertura' : 'Voltar à coleção'}><Icon name="back" /></Link></div><h1>Cadastro em lote</h1>
        {target && <p className="hint">Para a abertura de {target.name}</p>}
        <p className="hint">Um código por linha, com a quantidade se for mais de uma: <code>OP01-001 x3</code></p></header>
      <textarea className="bulk-input" rows={7} aria-label="Códigos" placeholder={'OP01-001 x3\nOP05-119\n2x ST01-012'} value={text} autoCapitalize="characters" autoCorrect="off" spellCheck={false} onChange={(e) => setText(e.target.value)} />
      {rows.length > 0 && <>
        <h2>Confira antes de salvar</h2>
        <ul className="bulk-rows">{rows.map((r, i) => (
          <li key={i} data-error={!!r.error}>{r.error || !r.entry
            ? <p><b>{r.raw}</b><span>{r.error}</span></p>
            : <>
                <span className="bulk-art"><CardImage src={imageUrl(index.catalog, r.entry.printing, 'small')} name="" code={r.entry.card.code} /></span>
                <div><b>{r.quantity}x {r.code}</b> {r.entry.card.name}
                  {r.options.length > 1
                    ? <select aria-label={`Variante de ${r.code}`} value={r.entry.printing.id} onChange={(e) => setPicked({ ...picked, [r.key]: e.target.value })}>{r.options.map((o) => <option key={o.printing.id} value={o.printing.id}>{o.printing.label || VARIANT[o.printing.kind]} ({o.set.code})</option>)}</select>
                    : <small>{r.entry.printing.label || VARIANT[r.entry.printing.kind]} ({r.entry.set.code})</small>}</div>
              </>}</li>
        ))}</ul>
        {!target && <details className="more"><summary>Detalhes para todas (condição, preço, local…)</summary>{form.fields(['normal', 'foil'], places)}</details>}
        <div className="actions sticky-actions"><button type="button" className="btn primary" disabled={!good.length || saving} onClick={() => void save()}>Adicionar {plural(total, 'carta', 'cartas')}</button>
          {bad > 0 && <span className="error">{plural(bad, 'linha com problema fica', 'linhas com problema ficam')} no texto para corrigir.</span>}</div>
      </>}
    </main>
  );
}

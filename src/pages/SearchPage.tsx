import { useDeferredValue, useMemo, useState } from 'react';
import { activeCount, applyFilters, NO_FILTERS, type Filters } from '../domain/filters';
import { useApp } from '../data/store';
import { Empty, Segmented } from '../ui/bits';
import { CardGrid } from '../ui/CardGrid';
import { Icon } from '../ui/Icon';
import { COLOR, plural, RARITIES, SET_KIND, TYPE, VARIANT } from '../ui/labels';
import { Sheet } from '../ui/Sheet';

/** Fora do componente para a busca sobreviver à troca de aba. */
let saved: Filters = NO_FILTERS;

export function SearchPage() {
  const { index, ownedIds } = useApp();
  const [f, setState] = useState(saved);
  const [open, setOpen] = useState(false);
  const setF = (next: Filters) => { saved = next; setState(next); };
  const deferred = useDeferredValue(f);
  const results = useMemo(() => applyFilters(index.entries, deferred, ownedIds), [index, deferred, ownedIds]);
  const n = activeCount(f);
  return (
    <main className="page">
      <header className="top sticky">
        <h1 className="sr">Buscar cartas</h1>
        <div className="search">
          <label><Icon name="search" /><input type="search" placeholder="Nome ou código" aria-label="Buscar por nome ou código" value={f.query} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setF({ ...f, query: e.target.value })} /></label>
          <button type="button" className="btn" aria-label={n ? `Filtros, ${n} ativos` : 'Filtros'} onClick={() => setOpen(true)}><Icon name="filter" />{n ? <b className="badge">{n}</b> : 'Filtros'}</button>
        </div>
        <p className="hint">{plural(results.length, 'impressão', 'impressões')}{n > 0 && <> · <button type="button" className="link" onClick={() => setF({ ...NO_FILTERS, query: f.query })}>Limpar filtros</button></>}</p>
      </header>
      {results.length ? <CardGrid entries={results} /> : <Empty title="Nada encontrado"><p>Tente parte do nome, o código sem hífen ou menos filtros.</p></Empty>}
      {open && <FilterSheet f={f} setF={setF} count={results.length} onClose={() => setOpen(false)} />}
    </main>
  );
}

function FilterSheet({ f, setF, count, onClose }: { f: Filters; setF: (f: Filters) => void; count: number; onClose: () => void }) {
  const { index } = useApp();
  const opts = useMemo(() => {
    const cards = index.catalog.cards;
    const nums = (pick: (c: (typeof cards)[number]) => number | null) => [...new Set(cards.map(pick).filter((v) => v !== null))].sort((a, b) => a - b);
    const count = (vals: string[]) => { const m = new Map<string, number>(); for (const v of vals) m.set(v, (m.get(v) ?? 0) + 1); return m; };
    return {
      costs: nums((c) => c.cost), powers: nums((c) => c.power),
      attributes: [...new Set(cards.flatMap((c) => c.attributes))].sort(),
      traits: [...new Set(cards.flatMap((c) => c.traits))].sort((a, b) => a.localeCompare(b)),
      keywords: [...count(cards.flatMap((c) => c.keywords))].sort((a, b) => b[1] - a[1]).map(([k]) => k),
      kinds: (Object.keys(VARIANT) as (keyof typeof VARIANT)[]).filter((k) => index.entries.some((e) => e.printing.kind === k)),
      rarities: RARITIES.filter((r) => index.entries.some((e) => e.printing.rarity === r)),
      types: (Object.keys(TYPE) as (keyof typeof TYPE)[]).filter((t) => cards.some((c) => c.type === t)),
    };
  }, [index]);

  const chips = <T extends string | number>(title: string, key: keyof Filters, values: readonly T[], text: (v: T) => string = String) => {
    const on = f[key] as T[];
    return <fieldset><legend>{title}</legend><div className="chips">{values.map((v) => (
      <button key={v} type="button" aria-pressed={on.includes(v)} data-color={key === 'colors' ? v : undefined} onClick={() => setF({ ...f, [key]: on.includes(v) ? on.filter((x) => x !== v) : [...on, v] })}>{text(v)}</button>
    ))}</div></fieldset>;
  };
  const picker = (title: string, key: 'sets' | 'traits', options: [string, string][], placeholder: string) => (
    <fieldset><legend>{title}</legend>
      <select aria-label={title} value="" onChange={(e) => e.target.value && setF({ ...f, [key]: [...f[key], e.target.value] })}>
        <option value="">{placeholder}</option>{options.filter(([v]) => !f[key].includes(v)).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      {f[key].length > 0 && <div className="chips">{f[key].map((v) => <button key={v} type="button" aria-pressed="true" aria-label={`Remover ${options.find(([o]) => o === v)?.[1] ?? v}`} onClick={() => setF({ ...f, [key]: f[key].filter((x) => x !== v) })}>{options.find(([o]) => o === v)?.[1] ?? v} ×</button>)}</div>}
    </fieldset>
  );

  return (
    <Sheet title="Filtros" onClose={onClose} footer={<>
      <button type="button" className="btn primary" onClick={onClose}>Ver {plural(count, 'impressão', 'impressões')}</button>
      <button type="button" className="btn" onClick={() => setF({ ...NO_FILTERS, query: f.query })}>Limpar</button>
    </>}>
      <div className="filters">
        <Segmented label="Na coleção" value={f.owned} options={[['all', 'Todas'], ['have', 'Tenho'], ['missing', 'Não tenho']]} onChange={(owned) => setF({ ...f, owned })} />
        {picker('Set', 'sets', index.sets.map((s) => [s.id, `${s.code} ${s.name}${s.kind === 'promo' ? ` (${SET_KIND.promo.toLowerCase()})` : ''}`]), 'Escolher set')}
        {chips('Cor', 'colors', Object.keys(COLOR), (c) => COLOR[c]!)}
        {chips('Tipo', 'types', opts.types, (t) => TYPE[t])}
        {chips('Variante', 'kinds', opts.kinds, (k) => VARIANT[k])}
        {chips('Raridade', 'rarities', opts.rarities)}
        {chips('Custo', 'costs', opts.costs)}
        {chips('Power', 'powers', opts.powers)}
        {chips('Counter', 'counters', [0, 1000, 2000], (v) => (v ? String(v) : 'Sem counter'))}
        {chips('Atributo', 'attributes', opts.attributes)}
        {picker('Característica', 'traits', opts.traits.map((t) => [t, t]), 'Escolher característica')}
        {chips('Efeito (precisa ter todos)', 'keywords', opts.keywords)}
      </div>
    </Sheet>
  );
}

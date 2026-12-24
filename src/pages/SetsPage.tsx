import { useMemo } from 'react';
import { Link } from 'react-router';
import { basicProgress, masterProgress } from '../domain/progress';
import type { SetKind } from '../domain/types';
import { repo, useApp } from '../data/store';
import { Count, Ruler, Segmented } from '../ui/bits';
import { date, plural, SET_KIND } from '../ui/labels';

/** OP e EB ficam juntos, por data: separados, os EB só apareciam depois de todos os OP. */
const GROUPS: SetKind[][] = [['booster', 'extra'], ['premium'], ['starter'], ['promo']];

export function SetsPage() {
  const { index, ownedIds, items, settings } = useApp();
  const mode = settings.progressMode;
  const rows = useMemo(() => index.sets.map((set) => {
    const entries = index.bySet.get(set.id) ?? [];
    return { set, p: mode === 'basic' ? basicProgress(set, entries, ownedIds) : masterProgress(entries, ownedIds) };
  }), [index, ownedIds, mode]);
  const don = useMemo(() => masterProgress(index.entries.filter((e) => e.card.type === 'DON!!'), ownedIds), [index, ownedIds]);
  const copies = items.reduce((n, i) => n + i.quantity, 0);

  return (
    <main className="page">
      <header className="top">
        <h1>Convés</h1>
        <p className="tally">{copies ? <><b>{plural(copies, 'carta', 'cartas')}</b>, {plural(ownedIds.size, 'impressão diferente', 'impressões diferentes')} de {index.entries.length.toLocaleString('pt-BR')}</> : 'Abra um set e toque em + nas cartas que você tem.'}</p>
        <Segmented label="Modo de progresso" value={mode} options={[['basic', 'Set básico'], ['master', 'Master set']]} onChange={(m) => void repo.saveSettings({ progressMode: m })} />
        <p className="hint">{mode === 'basic' ? 'Uma carta de cada código do set, em qualquer variante.' : 'Todas as impressões do set, com variantes e DON!!.'}</p>
      </header>
      {GROUPS.map((kinds) => (
        <section key={kinds[0]} className="set-group">
          <h2>{SET_KIND[kinds[0]!]}</h2>
          <ul>
            {rows.filter((r) => kinds.includes(r.set.kind)).map(({ set, p }) => (
              <li key={set.id}><Link className="set-row" to={`/sets/${encodeURIComponent(set.id)}`}>
                <b className="set-code" data-long={set.code.length > 5}>{set.code}</b>
                <span className="set-name">{set.name}<small>{index.upcoming.has(set.id) ? `Sai em ${date(set.releaseDate)}` : date(set.releaseDate)}</small></span>
                {p.total ? <Count p={p} /> : <span className="count">Sem cartas</span>}
                {p.total > 0 && <Ruler {...p} label={`Progresso de ${set.code}`} />}
              </Link></li>
            ))}
            {kinds.includes('premium') && <li><Link className="set-row" to="/don">
              <b className="set-code">DON!!</b><span className="set-name">Todos os DON!!<small>De todos os sets, no modo master</small></span><Count p={don} /><Ruler {...don} label="Progresso dos DON!!" />
            </Link></li>}
          </ul>
        </section>
      ))}
    </main>
  );
}

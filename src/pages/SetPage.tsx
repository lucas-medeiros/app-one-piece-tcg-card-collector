import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { defaultPrinting, isOwnCode, type Entry } from '../domain/catalogIndex';
import { completion } from '../domain/completion';
import { masterProgress, progressFor, type Progress } from '../domain/progress';
import type { CardSet } from '../domain/types';
import { repo, useApp } from '../data/store';
import { Count, Empty, Ruler, Segmented } from '../ui/bits';
import { CardGrid } from '../ui/CardGrid';
import { Icon } from '../ui/Icon';
import { date } from '../ui/labels';
import { MissingSheet } from '../ui/MissingSheet';
import { useMoney } from '../ui/useMoney';

type Show = 'all' | 'have' | 'missing';
const SHOW = [['all', 'Todas'], ['have', 'Tenho'], ['missing', 'Faltam']] as const;

export function SetPage() {
  const { index } = useApp();
  const { id = '' } = useParams();
  const set = index.setById.get(id);
  if (!set) return <main className="page"><Empty title="Set não encontrado"><Link to="/">Ver todos os sets</Link></Empty></main>;
  return <SetView key={id} set={set} entries={index.bySet.get(id) ?? []} />;
}

export function DonPage() {
  const { index } = useApp();
  const entries = useMemo(() => index.entries.filter((e) => e.card.type === 'DON!!'), [index]);
  const set: CardSet = { id: 'don', code: 'DON!!', name: 'Todos os DON!!', kind: 'promo', releaseDate: '', language: 'EN', ownPrefixes: [] };
  return <SetView set={set} entries={entries} masterOnly />;
}

function SetView({ set, entries, masterOnly = false }: { set: CardSet; entries: Entry[]; masterOnly?: boolean }) {
  const { ownedIds, settings, pricing } = useApp();
  const m = useMoney();
  const mode = masterOnly ? 'master' : settings.progressMode;
  const [show, setShow] = useState<Show>('all');
  const [listing, setListing] = useState(false);
  const p: Progress = useMemo(() => (masterOnly ? masterProgress(entries, ownedIds) : progressFor(mode, set, entries, ownedIds)), [masterOnly, mode, set, entries, ownedIds]);
  const c = useMemo(() => completion(pricing, mode, entries, p), [pricing, mode, entries, p]);

  // No básico, a grade tem uma carta por código: a que você tem ou, na falta, a versão comum.
  const shown = useMemo(() => {
    let list = entries;
    if (mode === 'basic') {
      const byCode = new Map<string, Entry[]>();
      for (const e of entries) if (e.card.numbered && isOwnCode(set, e.card.code)) byCode.set(e.card.code, [...(byCode.get(e.card.code) ?? []), e]);
      list = [...byCode.values()].map((v) => { const common = defaultPrinting(v)!; return ownedIds.has(common.printing.id) ? common : v.find((e) => ownedIds.has(e.printing.id)) ?? common; });
    }
    return show === 'all' ? list : list.filter((e) => ownedIds.has(e.printing.id) === (show === 'have'));
  }, [entries, mode, set, show, ownedIds]);

  return (
    <main className="page">
      <header className="top">
        <div className="crumbs"><Link to="/" className="icon-btn" aria-label="Voltar aos sets"><Icon name="back" /></Link><b>{set.code}</b>{set.releaseDate && <span>{date(set.releaseDate)}</span>}</div>
        <h1 className="set-title">{set.name}</h1>
        <div className="progress"><Ruler {...p} label={`Progresso de ${set.code}`} /><Count p={p} /></div>
        {c.rows.length > c.unpriced && <p className="tally">Completar custa <button type="button" className="link" onClick={() => setListing(true)}>{m.format(c.cost)}</button>{c.unpriced > 0 && `, fora ${c.unpriced} sem preço`}</p>}
        {!masterOnly && <Segmented label="Modo de progresso" value={mode} options={[['basic', 'Set básico'], ['master', 'Master set']]} onChange={(m) => void repo.saveSettings({ progressMode: m })} />}
        <div className="toolbar"><Segmented label="Mostrar" value={show} options={SHOW} onChange={setShow} /><button type="button" className="btn" aria-label="Lista do que falta" onClick={() => setListing(true)} disabled={!p.total}><Icon name="list" />Lista</button></div>
      </header>
      {shown.length ? <CardGrid entries={shown} dimMissing={show === 'all'} />
        : <Empty title={!entries.length ? 'Nenhuma carta divulgada ainda' : show === 'have' ? 'Você ainda não tem cartas deste set' : 'Não falta nenhuma'} />}
      {listing && <MissingSheet set={set} mode={mode} progress={p} completion={c} onClose={() => setListing(false)} />}
    </main>
  );
}

import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { addPage, appendSlots, changeLayout, newBinder, nextEmpty, pageCount, pageSize, removePage, setSlot, slotOf, swapSlots } from '../domain/binder';
import { defaultPrinting, imageUrl, isOwnCode, type Entry } from '../domain/catalogIndex';
import { applyFilters, NO_FILTERS } from '../domain/filters';
import type { Binder } from '../domain/types';
import { repo, useApp } from '../data/store';
import { Empty, Segmented, toast } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { Icon } from '../ui/Icon';
import { plural } from '../ui/labels';
import { Sheet } from '../ui/Sheet';
import { CollectionNav } from '../ui/Subnav';
import { useCardParam } from '../ui/useCardParam';

const LAYOUTS = [['3', '3x3'], ['4', '4x3']] as const;

export function BindersPage() {
  const { binders, index, ownedIds } = useApp();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const rows = binders.toSorted((a, b) => a.name.localeCompare(b.name));
  return (
    <main className="page">
      <header className="top"><h1>Pastas</h1><CollectionNav />{rows.length > 0 && <div><button type="button" className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" />Nova pasta</button></div>}</header>
      {rows.length ? <ul className="binders">{rows.map((b) => {
        const cards = b.slots.filter((s) => s !== null);
        const have = cards.filter((s) => ownedIds.has(s.printingId)).length;
        return <li key={b.id}><Link to={`/pastas/${b.id}`}>
          <span className="pocket-page mini" data-cols={b.cols}>{b.slots.slice(0, pageSize(b)).map((s, i) => { const e = s && index.byId.get(s.printingId); return <span key={i} className="pocket">{e && <CardImage src={imageUrl(index.catalog, e.printing, 'small')} name="" code="" />}</span>; })}</span>
          <b>{b.name}</b><small>{plural(cards.length, 'carta', 'cartas')} em {plural(pageCount(b), 'página', 'páginas')}{have < cards.length && `, faltam ${cards.length - have}`}</small></Link></li>;
      })}</ul>
        : <Empty title="Nenhuma pasta ainda"><p>Monte páginas de 9 ou 12 bolsos como no seu binder, com o que você tem e o que ainda falta.</p><button type="button" className="btn primary" onClick={() => setCreating(true)}>Criar pasta</button></Empty>}
      {creating && <BinderForm onClose={() => setCreating(false)} onSave={async (name, cols) => { const b = newBinder(name, cols); await repo.saveBinder(b); void navigate(`/pastas/${b.id}`); }} />}
    </main>
  );
}

function BinderForm({ binder, onSave, onClose, onDelete }: { binder?: Binder; onSave: (name: string, cols: Binder['cols']) => Promise<void>; onClose: () => void; onDelete?: () => void }) {
  const [name, setName] = useState(binder?.name ?? '');
  const [cols, setCols] = useState<Binder['cols']>(binder?.cols ?? 3);
  const [confirming, setConfirming] = useState(false);
  const submit = (e: FormEvent) => { e.preventDefault(); if (name.trim()) void onSave(name.trim(), cols); };
  return (
    <Sheet title={binder ? 'Editar pasta' : 'Nova pasta'} onClose={onClose}>
      <form onSubmit={submit} className="lot-editor">
        <div className="form"><label className="wide">Nome<input autoFocus required maxLength={60} placeholder="Ex.: Romance Dawn" value={name} onChange={(e) => setName(e.target.value)} /></label>
          <div className="wide field"><span>Bolsos por página</span><Segmented label="Bolsos por página" value={String(cols) as '3' | '4'} options={LAYOUTS} onChange={(v) => setCols(v === '3' ? 3 : 4)} /></div></div>
        {binder && cols !== binder.cols && <p className="hint">As cartas seguem na mesma ordem, redistribuídas nas novas páginas.</p>}
        <div className="actions"><button type="submit" className="btn primary">{binder ? 'Salvar' : 'Criar pasta'}</button><button type="button" className="btn" onClick={onClose}>Cancelar</button>
          {onDelete && <button type="button" className="btn danger" onClick={() => (confirming ? onDelete() : setConfirming(true))}>{confirming ? 'Confirmar exclusão' : 'Excluir pasta'}</button>}</div>
        {confirming && <p className="hint">Só a pasta some. As cartas continuam na coleção.</p>}
      </form>
    </Sheet>
  );
}

export function BinderPage() {
  const { binders } = useApp();
  const { id } = useParams();
  const b = binders.find((x) => x.id === id);
  if (!b) return <main className="page"><Empty title="Pasta não encontrada"><Link to="/pastas">Ver todas as pastas</Link></Empty></main>;
  return <BinderView key={b.id} b={b} />;
}

function BinderView({ b }: { b: Binder }) {
  const { index, ownedIds } = useApp();
  const { open } = useCardParam();
  const navigate = useNavigate();
  const [wantedPage, setPage] = useState(0);
  /** Bolso escolhido para mover, ver ou esvaziar. */
  const [held, setHeld] = useState<number | null>(null);
  const [picking, setPicking] = useState<number | null>(null);
  const [filling, setFilling] = useState(false);
  const [editing, setEditing] = useState(false);
  const size = pageSize(b), pages = pageCount(b), page = Math.min(wantedPage, pages - 1);
  const edit = (change: (b: Binder) => Binder) => repo.editBinder(b.id, change);
  const heldSlot = held === null ? null : b.slots[held] ?? null;

  const tap = (at: number) => {
    if (held !== null && heldSlot) {
      if (held !== at) void edit((x) => swapSlots(x, held, at));
      setHeld(null);
    } else if (b.slots[at]) setHeld(at);
    else setPicking(at);
  };
  return (
    <main className="page narrow">
      <header className="top">
        <div className="crumbs"><Link to="/pastas" className="icon-btn" aria-label="Voltar às pastas"><Icon name="back" /></Link><span>Pastas</span></div>
        <div className="toolbar set-title"><h1>{b.name}</h1><button type="button" className="btn" onClick={() => setEditing(true)}><Icon name="edit" />Editar</button></div>
      </header>
      <div className="pager"><button type="button" className="icon-btn" aria-label="Página anterior" disabled={page === 0} onClick={() => setPage(page - 1)}><Icon name="back" /></button>
        <b>Página {page + 1} de {pages}</b><button type="button" className="icon-btn" aria-label="Próxima página" disabled={page === pages - 1} onClick={() => setPage(page + 1)}><Icon name="next" /></button></div>
      <div className="pocket-page" data-cols={b.cols}>{b.slots.slice(page * size, (page + 1) * size).map((s, i) => {
        const at = page * size + i, e = s && index.byId.get(s.printingId);
        return <button key={at} type="button" className="pocket" data-dim={!!s && !ownedIds.has(s.printingId)} aria-pressed={held === at} onClick={() => tap(at)}
          aria-label={s ? `Bolso ${i + 1}: ${s.code} ${s.name}${ownedIds.has(s.printingId) ? '' : ', falta'}` : `Bolso ${i + 1} vazio${heldSlot ? ', mover para cá' : ', adicionar carta'}`}>
          {s ? <CardImage src={e ? imageUrl(index.catalog, e.printing, 'small') : null} name={s.name} code={s.code} /> : <Icon name="plus" />}</button>;
      })}</div>
      {heldSlot ? <div className="notice held" role="status"><p><b>{heldSlot.code} {heldSlot.name}</b><br />Toque no bolso de destino, em qualquer página.</p>
        <div className="actions"><button type="button" className="btn" onClick={() => { setHeld(null); open(heldSlot.printingId); }}>Ver carta</button><button type="button" className="btn" onClick={() => { void edit((x) => setSlot(x, held!, null)); setHeld(null); }}>Tirar</button><button type="button" className="btn" onClick={() => setHeld(null)}>Cancelar</button></div></div>
        : <div className="actions binder-actions"><button type="button" className="btn primary" onClick={() => setFilling(true)}>Preencher com um set</button>
          <button type="button" className="btn" onClick={() => void edit(addPage).then(() => setPage(pages))}><Icon name="plus" />Página</button>
          {pages > 1 && b.slots.slice(page * size, (page + 1) * size).every((s) => s === null) && <button type="button" className="btn" onClick={() => void edit((x) => removePage(x, page))}>Tirar esta página</button>}</div>}
      <p className="hint">Cartas apagadas são as que você ainda não tem. Montar a pasta não muda a coleção.</p>

      {picking !== null && <CardPicker title={`Página ${Math.floor(picking / size) + 1}, bolso ${(picking % size) + 1}`} onClose={() => setPicking(null)} onPick={(e) => {
        void edit((x) => setSlot(x, picking, slotOf(e)));
        // Segue para o próximo bolso vazio: dá para encher a página sem fechar a busca.
        const next = nextEmpty(setSlot(b, picking, slotOf(e)), picking);
        setPicking(next < 0 ? null : next);
        if (next >= 0) setPage(Math.floor(next / size));
      }} />}
      {filling && <FillSheet onClose={() => setFilling(false)} onFill={(cards) => { void edit((x) => appendSlots(x, cards.map(slotOf))); toast(plural(cards.length, 'carta colocada', 'cartas colocadas')); setFilling(false); }} />}
      {editing && <BinderForm binder={b} onClose={() => setEditing(false)} onSave={async (name, cols) => { await edit((x) => ({ ...changeLayout(x, cols), name })); setPage(0); setEditing(false); }}
        onDelete={() => void repo.removeBinder(b.id).then(() => navigate('/pastas', { replace: true }))} />}
    </main>
  );
}

function CardPicker({ title, onPick, onClose }: { title: string; onPick: (e: Entry) => void; onClose: () => void }) {
  const { index, ownedIds } = useApp();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<'have' | 'all'>(ownedIds.size ? 'have' : 'all');
  const found = applyFilters(index.entries, { ...NO_FILTERS, query, owned: scope }, ownedIds);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="search"><label><Icon name="search" /><input type="search" placeholder="Nome ou código" aria-label="Buscar carta" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
      <Segmented label="Onde buscar" value={scope} options={[['have', 'Tenho'], ['all', 'Todas']]} onChange={setScope} />
      <p className="hint">{plural(found.length, 'carta', 'cartas')}{found.length > 60 && ', mostrando as 60 primeiras'}. Toque para colocar no bolso.</p>
      <div className="picker">{found.slice(0, 60).map((e) => <button key={e.printing.id} type="button" onClick={() => onPick(e)}>
        <span className="tile-art"><CardImage src={imageUrl(index.catalog, e.printing, 'small')} name={e.card.name} code={e.card.code} /></span><small>{e.card.numbered ? e.card.code : 'DON!!'} {e.printing.label}</small></button>)}</div>
    </Sheet>
  );
}

function FillSheet({ onFill, onClose }: { onFill: (cards: Entry[]) => void; onClose: () => void }) {
  const { index, ownedIds } = useApp();
  const sets = index.sets.filter((s) => index.bySet.get(s.id)?.length);
  const [id, setId] = useState(sets.find((s) => index.bySet.get(s.id)!.some((e) => ownedIds.has(e.printing.id)))?.id ?? sets[0]!.id);
  const [what, setWhat] = useState<'mine' | 'basic' | 'master'>('basic');
  const set = index.setById.get(id)!, all = index.bySet.get(id)!;
  const cards = what === 'master' ? all : what === 'mine' ? all.filter((e) => ownedIds.has(e.printing.id))
    : [...Map.groupBy(all.filter((e) => e.card.numbered && isOwnCode(set, e.card.code)), (e) => e.card.code).values()].map((v) => v.find((e) => ownedIds.has(e.printing.id)) ?? defaultPrinting(v)!);
  return (
    <Sheet title="Preencher com um set" onClose={onClose} footer={<><button type="button" className="btn primary" disabled={!cards.length} onClick={() => onFill(cards)}>Colocar {plural(cards.length, 'carta', 'cartas')}</button><button type="button" className="btn" onClick={onClose}>Cancelar</button></>}>
      <div className="form"><label className="wide">Set<select value={id} onChange={(e) => setId(e.target.value)}>{sets.map((s) => <option key={s.id} value={s.id}>{s.code} {s.name}</option>)}</select></label></div>
      <Segmented label="Quais cartas" value={what} options={[['mine', 'Só as que tenho'], ['basic', 'Set básico'], ['master', 'Master set']]} onChange={setWhat} />
      <p className="hint">Elas entram em ordem de código, depois da última carta da pasta. As que você não tem aparecem apagadas.</p>
    </Sheet>
  );
}

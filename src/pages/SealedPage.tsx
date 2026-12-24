import { useMemo, useState, type FormEvent } from 'react';
import { parseDecimal } from '../domain/money';
import { fold } from '../domain/text';
import type { Currency, SealedItem, SealedKind, SealedProduct } from '../domain/types';
import { isQuantity } from '../domain/validate';
import { summarize } from '../domain/value';
import { repo, useApp } from '../data/store';
import { Empty, toast } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { usePlaces } from '../ui/CardSheet';
import { Icon } from '../ui/Icon';
import { date, plural, SEALED } from '../ui/labels';
import { ManualPrice } from '../ui/ManualPrice';
import { SaleForm } from '../ui/SaleForm';
import { Sheet } from '../ui/Sheet';
import { CollectionNav } from '../ui/Subnav';
import { useMoney } from '../ui/useMoney';

const KINDS = Object.keys(SEALED) as SealedKind[];
type Editing = { product: Pick<SealedProduct, 'id' | 'name'>; setCode: string; item?: SealedItem };

export function SealedPage() {
  const { sealed, pricing, index } = useApp();
  const m = useMoney();
  const [picking, setPicking] = useState(false);
  const [editing, setEditing] = useState<Editing | null>(null);
  const s = useMemo(() => summarize(pricing, [], sealed), [pricing, sealed]);
  const products = useMemo(() => new Map((index.catalog.sealed ?? []).map((p) => [p.id, p])), [index]);
  const rows = sealed.toSorted((a, b) => a.snapshot.name.localeCompare(b.snapshot.name));
  return (
    <main className="page narrow">
      <header className="top"><h1>Selados</h1><CollectionNav />
        <div className="toolbar"><p className="tally">{sealed.length > 0 && <><b>{plural(s.copies, 'produto', 'produtos')}</b>, {m.format(s.value)}{s.unpriced > 0 && ` (${s.unpriced} sem preço)`}</>}</p>
          {sealed.length > 0 && <button type="button" className="btn primary" onClick={() => setPicking(true)}><Icon name="plus" />Adicionar</button>}</div>
      </header>
      {rows.length ? <ul>{rows.map((i) => {
        const price = m.priceOf(i.productId), p = products.get(i.productId);
        return <li key={i.id}><button type="button" className="row" onClick={() => setEditing({ product: { id: i.productId, name: i.snapshot.name }, setCode: i.snapshot.setCode, item: i })}>
          <ProductArt product={p} /><span className="row-text"><b>{i.snapshot.name}</b><small>{[`${i.quantity}x`, i.pricePaid !== null && `pagou ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: i.currency }).format(i.pricePaid)} cada`, i.location].filter(Boolean).join(' · ')}</small></span>
          <span className="row-value"><b>{price ? m.format(price.value * i.quantity) : 'Sem preço'}</b>{price && i.quantity > 1 && <small>{price.text} cada</small>}</span></button></li>;
      })}</ul>
        : <Empty title="Nenhum produto selado"><p>Registre boosters, boxes, decks e cases fechados. Eles entram no valor da coleção.</p><button type="button" className="btn primary" onClick={() => setPicking(true)}>Adicionar produto</button></Empty>}
      {picking && <ProductPicker products={index.catalog.sealed ?? []} onClose={() => setPicking(false)} onPick={(p) => { setPicking(false); setEditing({ product: p, setCode: index.setById.get(p.setId)?.code ?? '' }); }} />}
      {editing && <SealedSheet key={editing.item?.id ?? editing.product.id} editing={editing} product={products.get(editing.product.id)} onClose={() => setEditing(null)} />}
    </main>
  );
}

function ProductArt({ product }: { product: SealedProduct | undefined }) {
  const { index } = useApp();
  return <span className="row-art square"><CardImage src={product?.imageId ? index.catalog.images.small.replace('{id}', product.imageId) : null} name="" code="" /></span>;
}

function ProductPicker({ products, onPick, onClose }: { products: SealedProduct[]; onPick: (p: SealedProduct) => void; onClose: () => void }) {
  const { index } = useApp();
  const m = useMoney();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SealedKind | null>(null);
  const words = fold(query).split(' ').filter(Boolean);
  const found = products
    .filter((p) => (!kind || p.kind === kind) && words.every((w) => ` ${fold(`${p.name} ${index.setById.get(p.setId)?.code ?? ''}`)}`.includes(` ${w}`)))
    .sort((a, b) => (index.setById.get(b.setId)?.releaseDate ?? '').localeCompare(index.setById.get(a.setId)?.releaseDate ?? '') || a.name.localeCompare(b.name));
  return (
    <Sheet title="Adicionar selado" onClose={onClose}>
      <div className="search"><label><Icon name="search" /><input type="search" placeholder="Nome ou set, ex.: OP05 box" aria-label="Buscar produto" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
      <div className="chips">{KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>{SEALED[k]}</button>)}</div>
      <p className="hint">{plural(found.length, 'produto', 'produtos')}{found.length > 60 && ', mostrando os 60 mais recentes'}</p>
      <ul>{found.slice(0, 60).map((p) => <li key={p.id}><button type="button" className="row" onClick={() => onPick(p)}><ProductArt product={p} />
        <span className="row-text"><b>{p.name}</b><small>{index.setById.get(p.setId)?.code}</small></span><span className="row-value"><b>{m.priceOf(p.id)?.text ?? 'Sem preço'}</b></span></button></li>)}</ul>
    </Sheet>
  );
}

function SealedSheet({ editing: { product: p, setCode, item }, product, onClose }: { editing: Editing; product: SealedProduct | undefined; onClose: () => void }) {
  const { stored } = useApp();
  const places = usePlaces();
  const m = useMoney();
  const price = m.priceOf(p.id);
  const [f, setF] = useState({ quantity: String(item?.quantity ?? 1), paid: item?.pricePaid != null ? String(item.pricePaid).replace('.', ',') : '', currency: item?.currency ?? ('BRL' as Currency), acquiredAt: item?.acquiredAt ?? '', location: item?.location ?? '', note: item?.note ?? '' });
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [selling, setSelling] = useState(false);
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const quantity = Number(f.quantity), pricePaid = f.paid.trim() ? parseDecimal(f.paid) : null;
    if (!isQuantity(quantity)) return setError('Use uma quantidade entre 1 e 9999.');
    if (f.paid.trim() && pricePaid === null) return setError('Preço pago não reconhecido. Use o formato 12,50.');
    const now = new Date().toISOString();
    await repo.saveSealed({
      id: item?.id ?? crypto.randomUUID(), productId: p.id, snapshot: { name: p.name, setCode }, quantity, pricePaid, currency: f.currency,
      acquiredAt: f.acquiredAt || null, location: f.location.trim(), note: f.note.trim(), createdAt: item?.createdAt ?? now, updatedAt: now,
    });
    toast(item ? 'Selado atualizado' : 'Selado adicionado');
    onClose();
  };
  return (
    <Sheet title={p.name} onClose={onClose}>
      <div className="sealed-head"><ProductArt product={product} /><div className="price">{price ? <p><b>{price.text}</b> {price.usd && <span>({price.usd})</span>}</p> : <p className="none">Sem preço de mercado na fonte.</p>}
        {price && <small>{price.source === 'manual' ? 'Preço informado por você.' : `${stored.prices.source}, ${date(stored.prices.updatedAt)}.`}</small>}<ManualPrice id={p.id} /></div></div>
      <form className="lot-editor" onSubmit={(e) => void submit(e)} noValidate>
        <div className="form">
          <label>Quantidade<input type="number" inputMode="numeric" min={1} max={9999} value={f.quantity} onChange={(e) => set({ quantity: e.target.value })} /></label>
          <label>Data da compra<input type="date" value={f.acquiredAt} onChange={(e) => set({ acquiredAt: e.target.value })} /></label>
          <label className="wide">Preço pago por unidade<span className="joined"><select aria-label="Moeda" value={f.currency} onChange={(e) => set({ currency: e.target.value as Currency })}><option value="BRL">R$</option><option value="USD">US$</option></select><input inputMode="decimal" placeholder="0,00" value={f.paid} onChange={(e) => set({ paid: e.target.value })} /></span></label>
          <label className="wide">Onde está guardado<input list="locais-selados" value={f.location} onChange={(e) => set({ location: e.target.value })} /><datalist id="locais-selados">{places.map((x) => <option key={x} value={x} />)}</datalist></label>
          <label className="wide">Observação<textarea rows={2} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
          {error && <p className="error wide" role="alert">{error}</p>}
        </div>
        <div className="actions"><button type="submit" className="btn primary">{item ? 'Salvar alterações' : 'Adicionar'}</button><button type="button" className="btn" onClick={onClose}>Cancelar</button>
          {item && <button type="button" className="btn" onClick={() => setSelling(true)}><Icon name="tag" />Vender</button>}
          {item && <button type="button" className="btn danger" onClick={() => (confirming ? void repo.removeSealed(item.id).then(() => { toast('Selado excluído'); onClose(); }) : setConfirming(true))}>{confirming ? 'Confirmar exclusão' : 'Excluir'}</button>}</div>
      </form>
      {selling && item && <SaleForm from={{ kind: 'sealed', lots: [item] }} onClose={() => setSelling(false)} onSold={onClose} />}
    </Sheet>
  );
}

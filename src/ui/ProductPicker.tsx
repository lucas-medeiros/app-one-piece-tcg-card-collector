import { useState } from 'react';
import { fold } from '../domain/text';
import type { SealedKind, SealedProduct } from '../domain/types';
import { useApp } from '../data/store';
import { CardImage } from './CardGrid';
import { Icon } from './Icon';
import { plural, SEALED } from './labels';
import { Sheet } from './Sheet';
import { useMoney } from './useMoney';

const KINDS = Object.keys(SEALED) as SealedKind[];

export function ProductArt({ product }: { product: SealedProduct | undefined }) {
  const { index } = useApp();
  return <span className="row-art square"><CardImage src={product?.imageId ? index.catalog.images.small.replace('{id}', product.imageId) : null} name="" code="" /></span>;
}

export function ProductPicker({ products, title = 'Adicionar selado', onPick, onClose }: { title?: string; products: SealedProduct[]; onPick: (p: SealedProduct) => void; onClose: () => void }) {
  const { index } = useApp();
  const m = useMoney();
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SealedKind | null>(null);
  const words = fold(query).split(' ').filter(Boolean);
  const found = products
    .filter((p) => (!kind || p.kind === kind) && words.every((w) => ` ${fold(`${p.name} ${index.setById.get(p.setId)?.code ?? ''}`)}`.includes(` ${w}`)))
    .sort((a, b) => (index.setById.get(b.setId)?.releaseDate ?? '').localeCompare(index.setById.get(a.setId)?.releaseDate ?? '') || a.name.localeCompare(b.name));
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="search"><label><Icon name="search" /><input type="search" placeholder="Nome ou set, ex.: OP05 box" aria-label="Buscar produto" value={query} onChange={(e) => setQuery(e.target.value)} /></label></div>
      <div className="chips">{KINDS.map((k) => <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(kind === k ? null : k)}>{SEALED[k]}</button>)}</div>
      <p className="hint">{plural(found.length, 'produto', 'produtos')}{found.length > 60 && ', mostrando os 60 mais recentes'}</p>
      <ul>{found.slice(0, 60).map((p) => <li key={p.id}><button type="button" className="row" onClick={() => onPick(p)}><ProductArt product={p} />
        <span className="row-text"><b>{p.name}</b><small>{index.setById.get(p.setId)?.code}</small></span><span className="row-value"><b>{m.priceOf(p.id)?.text ?? 'Sem preço'}</b></span></button></li>)}</ul>
    </Sheet>
  );
}

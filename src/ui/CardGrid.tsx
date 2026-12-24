import { useWindowVirtualizer } from '@tanstack/react-virtual';
import { memo, useLayoutEffect, useRef, useState } from 'react';
import { imageUrl, type Entry } from '../domain/catalogIndex';
import { repo, useApp } from '../data/store';
import { toast } from './bits';
import { Icon } from './Icon';
import { VARIANT } from './labels';
import { useCardParam } from './useCardParam';

const GAP = 10, META = 92, RATIO = 88 / 63;

/** Grade virtualizada: só as linhas visíveis existem na página, mesmo com o catálogo inteiro. */
export function CardGrid({ entries, dimMissing = false }: { entries: Entry[]; dimMissing?: boolean }) {
  const { owned, index } = useApp();
  const { open } = useCardParam();
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ width: 0, top: 0 });
  useLayoutEffect(() => {
    const el = ref.current!;
    const measure = () => setBox((b) => {
      const next = { width: el.clientWidth, top: el.getBoundingClientRect().top + scrollY };
      return b.width === next.width && b.top === next.top ? b : next;
    });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(document.body);
    return () => ro.disconnect();
  }, []);

  const cols = Math.max(2, Math.floor((box.width + GAP) / (112 + (box.width > 700 ? 40 : 0) + GAP)));
  const cell = (box.width - GAP * (cols - 1)) / cols;
  const rowHeight = Math.round(cell * RATIO + META);
  const v = useWindowVirtualizer({ count: box.width ? Math.ceil(entries.length / cols) : 0, estimateSize: () => rowHeight + GAP, overscan: 3, scrollMargin: box.top });
  useLayoutEffect(() => v.measure(), [v, rowHeight]);

  return (
    <div ref={ref} className="grid" style={{ height: v.getTotalSize() }}>
      {v.getVirtualItems().map((row) => (
        <div key={row.key} className="grid-row" style={{ transform: `translateY(${row.start - box.top}px)`, height: rowHeight, gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: GAP }}>
          {entries.slice(row.index * cols, (row.index + 1) * cols).map((e) => (
            <Tile key={e.printing.id} entry={e} src={imageUrl(index.catalog, e.printing, 'small')} quantity={owned.get(e.printing.id)?.total ?? 0} dim={dimMissing} onOpen={open} />
          ))}
        </div>
      ))}
    </div>
  );
}

const Tile = memo(function Tile({ entry, src, quantity, dim, onOpen }: { entry: Entry; src: string | null; quantity: number; dim: boolean; onOpen: (id: string) => void }) {
  const { card, printing } = entry;
  const label = printing.label || (printing.kind === 'base' ? '' : VARIANT[printing.kind]);
  const full = `${card.numbered ? `${card.code} ` : ''}${card.name}${label ? `, ${label}` : ''}`;
  const remove = async () => {
    if (!(await repo.quickRemove(printing.id))) {
      toast('Esta cópia tem detalhes. Remova pela ficha da carta.');
      onOpen(printing.id);
    }
  };
  return (
    <article className="tile" data-owned={quantity > 0} data-dim={dim && quantity === 0}>
      <button type="button" className="tile-art" onClick={() => onOpen(printing.id)} aria-label={`Abrir ${full}`}>
        <CardImage src={src} name={card.name} code={card.code} />
      </button>
      <div className="tile-text">
        <span className="tile-code">{card.numbered ? card.code : 'DON!!'}<em>{printing.rarity}</em></span>
        <span className="tile-label" title={full}>{label || card.name}</span>
      </div>
      <div className="stepper" data-empty={quantity === 0}>
        {quantity > 0 && <>
          <button type="button" aria-label={`Remover uma ${full}`} onClick={() => void remove()}><Icon name="minus" /></button>
          <output aria-label={`${quantity} na coleção`}>{quantity}</output>
        </>}
        <button type="button" aria-label={`Adicionar ${full}`} onClick={() => void repo.quickAdd(entry)}><Icon name="plus" /></button>
      </div>
    </article>
  );
});

export function CardImage({ src, name, code, eager }: { src: string | null; name: string; code: string; eager?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  if (!src || failed === src) return <span className="no-art"><b>{code}</b>{name}</span>;
  // crossOrigin: sem ele a resposta é opaca e o cache offline ocuparia muito mais espaço do que o real.
  return <img src={src} alt="" crossOrigin="anonymous" loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(src)} />;
}

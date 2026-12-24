import type { ReactNode } from 'react';
import { imageUrl } from '../domain/catalogIndex';
import type { CardSnapshot } from '../domain/types';
import { useApp } from '../data/store';
import { CardImage } from './CardGrid';
import { VARIANT } from './labels';
import { useCardParam } from './useCardParam';

/** Linha com miniatura, para listas em que o número importa mais que a arte. */
export function CardRow({ id, snapshot, detail, value, sub }: { id: string; snapshot?: CardSnapshot; detail?: ReactNode; value: ReactNode; sub?: ReactNode }) {
  const { index } = useApp();
  const { open } = useCardParam();
  const e = index.byId.get(id);
  const code = e ? (e.card.numbered ? e.card.code : 'DON!!') : snapshot?.code ?? '';
  const name = e?.card.name ?? snapshot?.name ?? 'Fora do catálogo';
  const label = e ? e.printing.label || (e.printing.kind === 'base' ? '' : VARIANT[e.printing.kind]) : snapshot?.label;
  return (
    <button type="button" className="row" onClick={() => open(id)}>
      <span className="row-art"><CardImage src={e ? imageUrl(index.catalog, e.printing, 'small') : null} name="" code="" /></span>
      <span className="row-text"><b>{name}</b><small>{[code, e?.set.code !== code.split('-')[0] && (e?.set.code ?? snapshot?.setCode), label].filter(Boolean).join(' · ')}</small>{detail && <small>{detail}</small>}</span>
      <span className="row-value"><b>{value}</b>{sub && <small>{sub}</small>}</span>
    </button>
  );
}

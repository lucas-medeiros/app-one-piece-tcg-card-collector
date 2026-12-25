import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';
import type { Entry } from '../domain/catalogIndex';
import { dayPrice, fromSet, type PulledCard } from '../domain/openings';
import type { Opening } from '../domain/types';
import { repo, useApp } from '../data/store';
import { toast } from './bits';
import { plural } from './labels';

export const queueOf = (id: string) => `leituras-${id}`;

/** Soma e tira cartas de uma abertura, guardando o preço do momento. */
export function useChangeOpening(id: string) {
  const { pricing } = useApp();
  return useCallback(async (rows: PulledCard[]) => {
    const stayed = await repo.changeOpening(id, rows.map((r) => ({ ...r, usd: dayPrice(pricing, r.entry.printing.id, r.finish) })));
    if (stayed) toast(`${plural(stayed, 'cópia continua', 'cópias continuam')} na coleção, com detalhes seus. Ajuste na ficha da carta.`);
  }, [id, pricing]);
}

/** Set do produto aberto, para mostrar primeiro as cartas dele. */
export function useProductSet(o: Pick<Opening, 'productId' | 'snapshot'> | undefined): string | null {
  const { index } = useApp();
  return useMemo(() => (o ? index.catalog.sealed?.find((p) => p.id === o.productId)?.setId ?? index.catalog.sets.find((s) => s.code === o.snapshot.setCode)?.id ?? null : null), [index, o]);
}

export interface OpeningTarget { id: string; name: string; path: string; queue: string; likely: (options: Entry[]) => Entry[]; add: (rows: { entry: Entry; quantity: number }[]) => Promise<void> }

/** Scanner e cadastro em lote com `?abertura=…` gravam na abertura em vez de só na coleção. */
export function useOpeningTarget(): OpeningTarget | null {
  const { openings } = useApp();
  const [params] = useSearchParams();
  const id = params.get('abertura') ?? '';
  const opening = openings.find((o) => o.id === id), name = opening?.snapshot.name;
  const setId = useProductSet(opening), change = useChangeOpening(id);
  return useMemo(() => (name === undefined ? null : {
    id, name, path: `/aberturas/${id}`, queue: queueOf(id), likely: (o) => fromSet(o, setId), add: (rows) => change(rows.map((r) => ({ ...r, finish: null }))),
  }), [id, name, setId, change]);
}

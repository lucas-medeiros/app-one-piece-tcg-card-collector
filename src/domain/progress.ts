import type { CardSet } from './types';
import { isOwnCode, type Entry } from './catalogIndex';

export interface Progress { have: number; total: number; missing: Entry[] }
export type Mode = 'basic' | 'master';

/**
 * Básico: um de cada código numerado do set; qualquer variante do próprio set serve.
 * SPs e reimpressões de outros sets que saem no mesmo booster só contam no master.
 */
export function basicProgress(set: CardSet, entries: Entry[], owned: ReadonlySet<string>): Progress {
  const byCode = new Map<string, { first: Entry; have: boolean }>();
  for (const e of entries) {
    if (!e.card.numbered || !isOwnCode(set, e.card.code)) continue;
    const row = byCode.get(e.card.code) ?? { first: e, have: false };
    row.have ||= owned.has(e.printing.id);
    byCode.set(e.card.code, row);
  }
  const rows = [...byCode.values()];
  return { have: rows.filter((r) => r.have).length, total: rows.length, missing: rows.filter((r) => !r.have).map((r) => r.first) };
}

/** Master: todas as impressões do set, incluindo variantes e DON!!. */
export function masterProgress(entries: Entry[], owned: ReadonlySet<string>): Progress {
  const missing = entries.filter((e) => !owned.has(e.printing.id));
  return { have: entries.length - missing.length, total: entries.length, missing };
}

export const progressFor = (mode: Mode, set: CardSet, entries: Entry[], owned: ReadonlySet<string>) =>
  mode === 'basic' ? basicProgress(set, entries, owned) : masterProgress(entries, owned);

export function cardLine(e: Entry, mode: Mode = 'master'): string {
  const name = e.card.numbered ? `${e.card.code} ${e.card.name}` : e.card.name;
  return mode === 'master' && e.printing.label ? `${name} (${e.printing.label})` : name;
}

export function missingText(set: CardSet, p: Progress, mode: Mode): string {
  const title = `${set.code} ${set.name}: ${mode === 'basic' ? 'set básico' : 'master set'}`;
  if (p.total === 0) return `${title}\nNenhuma carta divulgada ainda.`;
  if (p.missing.length === 0) return `${title}\nCompleto (${p.total} de ${p.total}).`;
  return [title, `Faltam ${p.missing.length} de ${p.total}`, '', ...p.missing.map((e) => cardLine(e, mode))].join('\n');
}

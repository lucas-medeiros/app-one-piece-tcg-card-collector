/** Cartas lidas pelo scanner que ainda não entraram na coleção. */
export interface ScanRow {
  code: string;
  /** Cópias lidas. */
  read: number;
  /** Quantas dessas cópias são de cada impressão. O que falta para chegar a `read` ainda espera a escolha da variante. */
  picks: Record<string, number>;
}

const sum = (picks: Record<string, number>) => Object.values(picks).reduce((n, q) => n + q, 0);
export const waiting = (r: ScanRow) => r.read - sum(r.picks);
const withPick = (picks: ScanRow['picks'], id: string, n: number) => {
  const { [id]: _, ...rest } = picks;
  return n > 0 ? { ...rest, [id]: n } : rest;
};

/** Soma cópias de um código. Se ele só tem uma impressão, não há o que escolher. A lida por último vai para o topo. */
export function addRead(rows: ScanRow[], code: string, quantity: number, printings: string[]): ScanRow[] {
  const old = rows.find((r) => r.code === code) ?? { code, read: 0, picks: {} };
  const row = { ...old, read: old.read + quantity };
  if (printings.length === 1) row.picks = { [printings[0]!]: row.read };
  return [row, ...rows.filter((r) => r.code !== code)];
}

/** Desfaz uma leitura: tira primeiro do que ainda não tem variante. */
export function undoRead(rows: ScanRow[], code: string): ScanRow[] {
  return rows.flatMap((r) => {
    if (r.code !== code) return [r];
    if (r.read <= 1) return [];
    const last = Object.keys(r.picks).at(-1);
    return [{ ...r, read: r.read - 1, picks: waiting(r) > 0 || !last ? r.picks : withPick(r.picks, last, r.picks[last]! - 1) }];
  });
}

/** Toque na imagem: as cópias sem variante vão para ela. Se todas estavam em uma só, por engano, elas mudam para esta. */
export function choose(r: ScanRow, id: string): ScanRow {
  const free = waiting(r);
  if (free > 0) return { ...r, picks: withPick(r.picks, id, (r.picks[id] ?? 0) + free) };
  return Object.keys(r.picks).length === 1 ? { ...r, picks: { [id]: r.read } } : r;
}

/** Acerto fino, para cópias da mesma carta em variantes diferentes. Passar do que foi lido aumenta o total; tirar deixa a cópia à espera. */
export function step(r: ScanRow, id: string, by: 1 | -1): ScanRow {
  const picks = withPick(r.picks, id, (r.picks[id] ?? 0) + by);
  return { ...r, picks, read: Math.max(r.read, sum(picks)) };
}

/** Separa o que já pode ser salvo do que continua esperando a variante. */
export function settle(rows: ScanRow[]): { ready: { id: string; quantity: number }[]; rest: ScanRow[] } {
  return {
    ready: rows.flatMap((r) => Object.entries(r.picks).map(([id, quantity]) => ({ id, quantity }))),
    rest: rows.filter((r) => waiting(r) > 0).map((r) => ({ code: r.code, read: waiting(r), picks: {} })),
  };
}

/** A fila fica guardada no aparelho até ser salva: o sistema pode fechar o app no meio de um lote. */
export function parseQueue(text: string | null, printingsOf: (code: string) => string[]): ScanRow[] {
  try {
    const raw: unknown = JSON.parse(text ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw.flatMap((r: Partial<ScanRow> | null) => {
      const ids = typeof r?.code === 'string' ? printingsOf(r.code) : [];
      if (!ids.length || !Number.isInteger(r!.read) || r!.read! < 1) return [];
      const picks = Object.fromEntries(Object.entries(r!.picks ?? {}).filter(([id, n]) => ids.includes(id) && Number.isInteger(n) && n > 0));
      return [{ code: r!.code!, read: Math.max(r!.read!, sum(picks)), picks }];
    });
  } catch { return []; }
}

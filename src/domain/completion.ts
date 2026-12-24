import { defaultPrinting, type Entry } from './catalogIndex';
import type { Mode, Progress } from './progress';
import { quote, type Pricing } from './value';

export interface MissingCard { entry: Entry; unit: number | null }
export interface Completion {
  rows: MissingCard[];
  cost: number;
  unpriced: number;
  /** Quanto as cartas mais caras pesam no total; null quando faltam poucas para isso dizer algo. */
  heavy: { count: number; cost: number } | null;
}

const HEAVY = 5;
const byPrice = (a: MissingCard, b: MissingCard) => (a.unit ?? Infinity) - (b.unit ?? Infinity) || a.entry.card.code.localeCompare(b.entry.card.code);

/**
 * Quanto custa comprar o que falta. No básico, a variante mais barata de cada código dentro do set, porque qualquer uma serve;
 * no master, cada impressão. Uma cópia de cada, da mais barata à mais cara; as sem preço ficam no fim e fora da soma.
 */
export function completion(p: Pricing, mode: Mode, entries: Entry[], progress: Progress): Completion {
  const priced = (entry: Entry): MissingCard => ({ entry, unit: quote(p, entry.printing.id)?.value ?? null });
  const variants = mode === 'basic' ? Map.groupBy(entries, (e) => e.card.code) : null;
  const rows = progress.missing.map((e) => {
    if (!variants) return priced(e);
    const options = variants.get(e.card.code)!, best = options.map(priced).sort(byPrice)[0]!;
    return best.unit === null ? priced(defaultPrinting(options) ?? e) : best;
  }).sort(byPrice);
  const known = rows.filter((r) => r.unit !== null), sum = (l: MissingCard[]) => l.reduce((n, r) => n + r.unit!, 0);
  return { rows, cost: sum(known), unpriced: rows.length - known.length, heavy: known.length > HEAVY * 2 ? { count: HEAVY, cost: sum(known.slice(-HEAVY)) } : null };
}

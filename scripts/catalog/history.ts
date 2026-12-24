/**
 * Preços passados. Cada dia baixado para o catálogo fica guardado em .cache e vira histórico;
 * o que falta vem dos arquivos diários do TCGCSV (um .7z de ~4 MB com todos os jogos), baixados uma única vez.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { path7za } from '7zip-bin';
import type { PriceFile, PriceHistory } from '../../src/domain/types';
import { rateOn, type DayRate } from './fx';
import { HEADERS, priceValues, type Price } from './tcgcsv';

type Values = PriceFile['values'];
const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
export const PERIODS = [1, 7, 30, 90];

/** Datas do histórico: as das variações, os últimos 13 domingos e o dia 1º dos últimos 12 meses. Domingos e dias 1º não mudam, então quase nada é baixado de novo. */
export function wantedDates(today: string): string[] {
  const t = Date.parse(today), d = new Date(t);
  const sunday = t - (d.getUTCDay() || 7) * DAY;
  return [...new Set([
    ...PERIODS.map((n) => iso(t - n * DAY)),
    ...Array.from({ length: 13 }, (_, i) => iso(sunday - i * 7 * DAY)),
    ...Array.from({ length: 12 }, (_, i) => iso(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1))),
  ])].filter((x) => x < today).sort();
}

async function fromArchive(date: string): Promise<Values> {
  const r = await fetch(`https://tcgcsv.com/archive/tcgplayer/prices-${date}.ppmd.7z`, { headers: HEADERS, signal: AbortSignal.timeout(60_000) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const dir = await mkdtemp(join(tmpdir(), 'conves-'));
  try {
    const file = join(dir, 'a.7z');
    await writeFile(file, Buffer.from(await r.arrayBuffer()));
    if (process.platform !== 'win32') await chmod(path7za, 0o755);
    await promisify(execFile)(path7za, ['x', file, `-o${dir}`, `${date}/68/*`, '-y']);
    const root = join(dir, date, '68'), rows: Price[] = [];
    for (const g of await readdir(root)) rows.push(...JSON.parse(await readFile(join(root, g, 'prices'), 'utf8')).results);
    return priceValues(rows);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Guarda os preços de hoje e devolve os dias pedidos. Um dia que falhar fica de fora, sem impedir a publicação. */
export async function loadDays(today: string, values: Values, root = '.cache/tcgcsv-historico'): Promise<Map<string, Values>> {
  await mkdir(root, { recursive: true });
  await writeFile(`${root}/${today}.json`, JSON.stringify(values));
  const wanted = wantedDates(today), days = new Map<string, Values>();
  for (const date of wanted) {
    const file = `${root}/${date}.json`;
    try {
      if (!existsSync(file)) {
        await writeFile(file, JSON.stringify(await fromArchive(date)));
        await new Promise((ok) => setTimeout(ok, 110));
      }
      days.set(date, JSON.parse(await readFile(file, 'utf8')));
    } catch (e) {
      console.warn(`Histórico de ${date} indisponível: ${e instanceof Error ? e.message : e}`);
    }
  }
  // Os últimos 100 dias ficam: viram os pontos de 7, 30 e 90 dias sem novo download.
  const limit = iso(Date.parse(today) - 100 * DAY);
  for (const f of await readdir(root)) if (f.slice(0, 10) < limit && !wanted.includes(f.slice(0, 10))) await rm(`${root}/${f}`);
  return days;
}

export function buildHistory(days: Map<string, Values>, current: Values, rates: DayRate[]): PriceHistory {
  const dates = [...days.keys()].sort();
  const values: PriceHistory['values'] = {};
  const put = (key: string, at: (v: Values[string] | undefined) => number | undefined) => {
    const line = dates.map((d) => at(days.get(d)![key.split('|')[0]!]) ?? null);
    if (line.some((v) => v !== null)) values[key] = line;
  };
  for (const [id, now] of Object.entries(current)) {
    // Compara sempre o mesmo acabamento: se hoje há preço normal, um dia só com foil conta como sem dado.
    put(id, (v) => (now.normal !== undefined ? v?.normal : v?.foil));
    if (now.normal !== undefined && now.foil !== undefined) put(`${id}|foil`, (v) => v?.foil);
  }
  return { schema: 1, dates, usdBrl: dates.map((d) => rateOn(rates, d)), values };
}

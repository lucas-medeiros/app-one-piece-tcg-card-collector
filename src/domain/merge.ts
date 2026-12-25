import { createBackup, parseBackup } from './backup';
import { DEFAULT_SETTINGS, type Settings, type UserData } from './types';

type Table = keyof UserData;
const KEY: { [T in Table]: keyof UserData[T][number] & string } = {
  items: 'id', sealed: 'id', wishlist: 'printingId', binders: 'id', decks: 'id', matches: 'id', sales: 'id', openings: 'id', manual: 'id', days: 'date',
};
export const TABLES = Object.keys(KEY) as Table[];
export const NO_DATA: UserData = { items: [], sealed: [], wishlist: [], binders: [], decks: [], matches: [], sales: [], openings: [], manual: [], days: [] };

type Row = object;
const idOf = (t: Table, row: Row) => String((row as Record<string, unknown>)[KEY[t]]);
export const rowsById = (t: Table, data: UserData): Map<string, Row> => new Map((data[t] as Row[]).map((r) => [idOf(t, r), r]));
/** Vale porque os dois lados passaram por `normalize`, que põe os campos sempre na mesma ordem. */
export const same = (a: Row | undefined, b: Row | undefined) => a === b || (!!a && !!b && JSON.stringify(a) === JSON.stringify(b));

/** Passa pelos mesmos validadores do backup: os dois lados ficam comparáveis, e nada inválido é enviado nem recebido. */
export const normalize = (data: UserData): UserData => parseBackup(JSON.stringify(createBackup(data, DEFAULT_SETTINGS))).data as UserData;

const stamp = (r: Row) => { const x = r as { updatedAt?: string; createdAt?: string }; return x.updatedAt ?? x.createdAt ?? ''; };

/**
 * Junta dois aparelhos a partir do último estado em comum (`base`), item por item.
 * Quem mudou vence quem não mudou, e por isso exclusões também passam. Se os dois mudaram o mesmo item, vale a mudança mais recente;
 * entre alterar e excluir, vale alterar, para não perder dados.
 */
export function merge(base: UserData, local: UserData, remote: UserData): UserData {
  const out = {} as Record<Table, Row[]>;
  for (const t of TABLES) {
    const b = rowsById(t, base), l = rowsById(t, local), r = rowsById(t, remote);
    out[t] = [...new Set([...r.keys(), ...l.keys()])].sort().flatMap((id) => {
      const [was, mine, theirs] = [b.get(id), l.get(id), r.get(id)];
      const kept = same(mine, theirs) || same(theirs, was) ? mine : same(mine, was) ? theirs : !mine ? theirs : !theirs ? mine : stamp(mine) >= stamp(theirs) ? mine : theirs;
      return kept ? [kept] : [];
    });
  }
  return out as unknown as UserData;
}

export interface Changes { added: number; changed: number; removed: number }
/** Conta o que muda de um estado para o outro. O retrato diário só conta quando é de um dia novo: ele se refaz a cada abertura. */
export function changes(from: UserData, to: UserData): Changes {
  const c: Changes = { added: 0, changed: 0, removed: 0 };
  for (const t of TABLES) {
    const a = rowsById(t, from), b = rowsById(t, to);
    for (const [id, row] of b) if (!a.has(id)) c.added++; else if (t !== 'days' && !same(a.get(id), row)) c.changed++;
    for (const id of a.keys()) if (!b.has(id)) c.removed++;
  }
  return c;
}
export const anyChange = (c: Changes) => c.added + c.changed + c.removed > 0;

/** O arquivo da nuvem é um backup comum, com um item por linha: dá para ler as diferenças no GitHub e importar qualquer versão antiga no app. */
export function toCloudFile(data: UserData, settings: Settings, now = new Date().toISOString()): string {
  const { items: _, ...head } = createBackup({ ...NO_DATA }, settings, now);
  const top = Object.entries(head).filter(([k]) => !TABLES.includes(k as Table)).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const lists = TABLES.map((t) => `${JSON.stringify(t)}: [${(data[t] as Row[]).map((r) => `\n${JSON.stringify(r)}`).join(',')}\n]`);
  return `{\n${[...top, ...lists].join(',\n')}\n}\n`;
}

/** Recusa arquivo de versão mais nova ou corrompido: nesse caso nada é enviado por cima. */
export const fromCloudFile = (text: string): UserData => ({ ...NO_DATA, ...parseBackup(text).data });

/** "dono/repositorio", aceitando também o endereço copiado do navegador. */
export function parseRepoName(s: string): string | null {
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([A-Za-z0-9-]+)\/([A-Za-z0-9._-]+?)(?:\.git)?\/?$/.exec(s.trim());
  return m && !/^\.+$/.test(m[2]!) ? `${m[1]}/${m[2]}` : null;
}

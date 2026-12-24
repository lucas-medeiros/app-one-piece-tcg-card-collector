import type { CollectionItem, Settings } from './types';
import { isObj, parseItem, parseSettings } from './validate';

export interface Backup { app: 'conves'; format: 1; exportedAt: string; items: CollectionItem[]; settings: Settings }

export const createBackup = (items: CollectionItem[], settings: Settings, now = new Date().toISOString()): Backup =>
  ({ app: 'conves', format: 1, exportedAt: now, items, settings });

/** Recusa o arquivo inteiro se algum item estiver corrompido: um backup restaurado pela metade perderia dados em silêncio. */
export function parseBackup(json: string): Backup {
  let v: unknown;
  try { v = JSON.parse(json); } catch { throw new Error('O arquivo não é um JSON válido.'); }
  if (!isObj(v) || v.app !== 'conves') throw new Error('Este arquivo não é um backup do Convés.');
  if (v.format !== 1) throw new Error('Backup de uma versão mais nova do app. Atualize o Convés e tente de novo.');
  if (!Array.isArray(v.items)) throw new Error('Backup sem a lista de cartas.');
  const seen = new Set<string>();
  const items = v.items.map((raw, i) => {
    const item = parseItem(raw);
    if (typeof item === 'string') throw new Error(`Item ${i + 1} do backup: ${item}. Nada foi alterado.`);
    if (seen.has(item.id)) throw new Error(`Item ${i + 1} do backup está repetido. Nada foi alterado.`);
    seen.add(item.id);
    return item;
  });
  return { app: 'conves', format: 1, exportedAt: typeof v.exportedAt === 'string' ? v.exportedAt : '', items, settings: parseSettings(v.settings) };
}

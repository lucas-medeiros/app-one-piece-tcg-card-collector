import { parseCode } from './text';

export interface BulkLine { raw: string; code: string | null; quantity: number; error: string | null }

const MAX = 999;

/** Uma linha só, sem separar por vírgula: nomes de carta podem ter vírgula. */
export function parseLine(line: string): BulkLine {
  // "4xOP01-016" (OPTCGSim) cola a quantidade no código; "_p1" no fim é o sufixo de arte de alguns sites.
  const raw = line.trim(), text = raw.replace(/^(\d+)\s*[x×]\s*(?=[a-z])/i, '$1x ').replace(/(\d{3})_[a-z]\d+\b/i, '$1');
  const code = parseCode(text);
  if (!code) return { raw, code: null, quantity: 0, error: 'Código não reconhecido' };
  const rest = text.replace(/\b(?:(?:OP|EB|ST|PRB)\d{2}|P)[-\s]?\d{3}\b/i, ' ').trim();
  const m = /^(?:[x×]\s*)?(\d+)(?:\s*[x×])?(?!\S)/i.exec(rest) ?? /(?:^|\s)[x×]\s*(\d+)$/i.exec(rest);
  const quantity = m ? Number(m[1]) : 1;
  if (quantity < 1 || quantity > MAX) return { raw, code, quantity: 0, error: `Quantidade deve ficar entre 1 e ${MAX}` };
  return { raw, code, quantity, error: null };
}

/** Aceita "4xOP01-001", "OP01-001 x3", "3x OP01-001", "3 OP01-001", "OP01-001 3" e "OP01-001"; separa por linha, vírgula ou ponto e vírgula. */
export const parseBulk = (text: string): BulkLine[] => text.split(/[\n,;]+/).filter((s) => s.trim()).map(parseLine);

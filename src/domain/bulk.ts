import { parseCode } from './text';

export interface BulkLine { raw: string; code: string | null; quantity: number; error: string | null }

const MAX = 999;

/** Aceita "OP01-001 x3", "3x OP01-001", "3 OP01-001", "OP01-001 3" e "OP01-001"; separa por linha, vírgula ou ponto e vírgula. */
export function parseBulk(text: string): BulkLine[] {
  return text.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean).map((raw) => {
    const code = parseCode(raw);
    if (!code) return { raw, code: null, quantity: 0, error: 'Código não reconhecido' };
    const rest = raw.replace(/\b(?:(?:OP|EB|ST|PRB)\d{2}|P)[-\s]?\d{3}\b/i, ' ').trim();
    const m = /^(?:[x×]\s*)?(\d+)(?:\s*[x×])?(?!\S)/i.exec(rest) ?? /(?:^|\s)[x×]\s*(\d+)$/i.exec(rest);
    const quantity = m ? Number(m[1]) : 1;
    if (quantity < 1 || quantity > MAX) return { raw, code, quantity: 0, error: `Quantidade deve ficar entre 1 e ${MAX}` };
    return { raw, code, quantity, error: null };
  });
}

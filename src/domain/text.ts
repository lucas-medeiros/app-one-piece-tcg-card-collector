/** Minúsculas, sem acento e sem pontuação: "Monkey.D.Luffy" e "monkey d luffy" viram a mesma coisa. */
export const fold = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export const foldCode = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

const CODE = /\b((?:OP|EB|ST|PRB)\d{2}|P)[-\s]?(\d{3})\b/i;
/** Normaliza "op01 001", "OP01001" e "op01-001" para "OP01-001". */
export function parseCode(s: string): string | null {
  const m = CODE.exec(s);
  return m ? `${m[1]!.toUpperCase()}-${m[2]}` : null;
}

/** Transforma o texto do OCR em códigos que existem no catálogo, desfazendo trocas comuns entre letra e número. */
const PREFIX: Record<string, string> = {
  OP: 'OP', '0P': 'OP', DP: 'OP', QP: 'OP', EB: 'EB', E8: 'EB', ST: 'ST', '5T': 'ST', S7: 'ST', '57': 'ST', PRB: 'PRB', PR8: 'PRB',
};
const DIGIT: Record<string, string> = { O: '0', D: '0', Q: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', T: '7' };
const digits = (s: string) => [...s].map((c) => DIGIT[c] ?? c).join('');

// Os "O?": o zero às vezes sai dobrado, como em "OPO05" e "OP0O7". Depois do código vem o selo de raridade, que o OCR cola nele.
const NUMBERED = /(PRB|PR8|[O0DQ]P|E[B8]|[S5][T7])-?O?([0-9ODQILZSBT])O?([0-9ODQILZSBT])-?([0-9ODQILZSBT]{3})/g;
const PROMO = /(?:^|[^A-Z0-9])P-?([0-9ODQILZSBT]{3})/g;

export const WHITELIST = 'OPEBSTR-0123456789';

export function readCodes(text: string, exists: (code: string) => boolean): string[] {
  const t = text.toUpperCase().replace(/[^A-Z0-9-]+/g, ' ');
  const found = [...t.matchAll(NUMBERED)].map((m) => `${PREFIX[m[1]!]}${digits(m[2]! + m[3]!)}-${digits(m[4]!)}`);
  if (!found.length) found.push(...[...t.matchAll(PROMO)].map((m) => `P-${digits(m[1]!)}`));
  return [...new Set(found)].filter(exists);
}

const WINDOW = 8;

/**
 * Um quadro só pode trocar 8 por 6 e cair em outra carta que existe. Por isso o código só vale quando quadros diferentes concordam.
 * Depois de aceito, ele não volta a valer enquanto a carta não sair da moldura.
 */
export class Votes {
  private frames: string[][] = [];
  private held: string | null = null;
  private unseen = 0;

  push(codes: string[]): string | null {
    if (this.held !== null) {
      this.unseen = codes.includes(this.held) ? 0 : this.unseen + 1;
      if (this.unseen >= WINDOW) this.release();
    }
    this.frames = [...this.frames, codes].slice(-WINDOW);
    const count = new Map<string, number>();
    for (const c of this.frames.flat()) count.set(c, (count.get(c) ?? 0) + 1);
    const [first, second] = [...count].sort((a, b) => b[1] - a[1]);
    if (!first || first[0] === this.held) return null;
    // Promos têm só três números para conferir, e pedem uma leitura a mais. Carta nova depois de outra também.
    const need = (first[0].startsWith('P-') ? 3 : 2) + (this.held === null ? 0 : 1);
    if (first[1] < need || (second && second[0] !== this.held && first[1] <= second[1] * 2)) return null;
    this.held = first[0];
    this.unseen = 0;
    this.frames = [];
    return first[0];
  }

  /** Aceita de novo a mesma carta, para registrar outra cópia. */
  release() {
    this.held = null;
    this.unseen = 0;
    this.frames = [];
  }
}

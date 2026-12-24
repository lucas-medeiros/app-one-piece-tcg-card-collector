/**
 * Regras de torneio que mudam com o tempo. Este é o arquivo a editar quando sair uma lista nova.
 * Fontes oficiais:
 *   banidas e pares: https://en.onepiece-cardgame.com/news/restriction.html
 *   formatos:        https://en.onepiece-cardgame.com/topics/013.php
 *   blocos trocados: https://en.onepiece-cardgame.com/news/blockicon-card.html
 */
export type Format = 'standard' | 'extra';

export interface Regulation {
  /** Data em que a lista passou a valer. */
  effectiveFrom: string;
  checkedAt: string;
  url: string;
  banned: string[];
  /** As duas cartas não podem estar no mesmo deck; vale também para o Leader. */
  pairs: [string, string][];
  /** Código e máximo de cópias. */
  restricted: Record<string, number>;
  blocks: Record<string, number>;
  /** Trocas de bloco anunciadas carta a carta. 'X' vale sempre no Standard. */
  blockOverrides: Record<string, number | 'X'>;
}

const each = <T>(codes: string, value: T) => Object.fromEntries(codes.trim().split(/\s+/).map((c) => [c, value]));
const range = (prefix: string, from: number, to: number, value: number, width = 2) =>
  Object.fromEntries(Array.from({ length: to - from + 1 }, (_, i) => [`${prefix}${String(from + i).padStart(width, '0')}`, value]));

export const REGULATION: Regulation = {
  effectiveFrom: '2026-11-27',
  checkedAt: '2026-12-24',
  url: 'https://en.onepiece-cardgame.com/news/restriction.html',
  banned: ['OP06-047', 'OP03-040', 'OP06-086', 'ST10-001', 'OP06-116', 'OP14-020'],
  pairs: [['OP07-115', 'EB04-058'], ['OP11-040', 'OP11-067'], ['OP11-040', 'OP08-069'], ['EB05-001', 'OP13-001'], ['EB05-001', 'OP01-002']],
  restricted: {},
  /** Número impresso no canto da carta, por set. Set novo que não estiver aqui aparece como "bloco não confirmado". */
  blocks: {
    ...range('OP', 1, 4, 1), ...range('OP', 5, 8, 2), ...range('OP', 9, 12, 3), ...range('OP', 13, 15, 4), ...range('OP', 16, 18, 5),
    EB01: 2, EB02: 3, EB03: 4, EB04: 4, EB05: 5, PRB01: 3, PRB02: 3,
    ...range('ST', 1, 9, 1), ...range('ST', 10, 14, 2), ...range('ST', 15, 28, 3), ST29: 4, ...range('ST', 30, 38, 5),
  },
  blockOverrides: {
    // Promos têm bloco por carta. As que não estão aqui ficam sem confirmação.
    ...range('P-', 1, 37, 1, 3), 'P-039': 1, ...range('P-', 41, 63, 2, 3), ...each('P-065 P-068 P-069 P-070 P-073 P-074 P-075 P-076', 2),
    ...each('P-071 P-072 P-077 P-078 P-079 P-081 P-082 P-083 P-084 P-085 P-088 P-089 P-090 P-091 P-092 P-093 P-096 P-097 P-098 P-099 P-100', 3),
    ...range('P-', 101, 107, 4, 3), ...each('P-110 P-111 P-112 P-113 P-115 P-117 P-119', 4), ...each('P-135 P-152 P-153 P-154 P-155 P-157 P-162', 5),
    ...each('OP01-039 OP01-055 OP02-005 OP02-068 OP03-008 OP03-044 OP03-048 OP03-072 OP03-097 OP04-016 OP04-077 OP04-096 ST01-011 ST02-007 ST06-008', 4),
    // Códigos com Super Parallel: valem no Standard em qualquer impressão.
    ...each(`EB01-006 EB02-061 EB03-061 EB04-044 EB05-014 OP01-016 OP01-120 OP02-013 OP03-122 OP04-083 OP05-069 OP05-074 OP05-119 OP06-118 OP06-119
      OP07-051 OP08-118 OP09-004 OP09-051 OP09-093 OP09-118 OP09-119 OP10-119 OP11-118 OP12-118 OP13-118 OP13-119 OP13-120 OP14-119 OP15-118
      OP16-063 OP16-065 OP16-073 OP17-005 OP17-022 OP17-062 OP17-112 OP17-118 OP18-031 OP18-065`, 'X' as const),
  },
};

export const blockOf = (code: string, r: Regulation = REGULATION): number | 'X' | null =>
  r.blockOverrides[code] ?? r.blocks[code.split('-')[0]!] ?? null;

/** O Standard perde um bloco todo 1º de abril: 2 a 5 até março de 2027, 3 a 6 no ano seguinte. */
export function oldestBlock(today: string): number {
  const [y, m] = today.split('-').map(Number) as [number, number];
  return Math.max(1, (m >= 4 ? y : y - 1) - 2024);
}

/** null quando o bloco da carta não é conhecido. */
export function inStandard(code: string, today: string, r: Regulation = REGULATION): boolean | null {
  const b = blockOf(code, r);
  return b === null ? null : b === 'X' || b >= oldestBlock(today);
}

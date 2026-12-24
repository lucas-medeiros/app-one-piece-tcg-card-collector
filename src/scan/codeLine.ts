/**
 * Acha a linha do código no canto da carta e a devolve limpa, em preto sobre branco.
 * O OCR lê bem uma linha isolada e mal um recorte com moldura, texto e arte em volta.
 * O tamanho das letras em relação à carta é sempre o mesmo, e é isso que guia a busca.
 */
export interface Gray { data: Float32Array; width: number; height: number }
export interface CodeLine { data: Uint8ClampedArray; width: number; height: number }

/** Altura das letras do código sobre a largura da carta. */
export const CAP_RATIO = 0.0154;
/** Altura das letras, em pixels, com que a busca trabalha. */
export const CAP = 32;
/** Onde procurar, em frações da carta. Passa um pouco da borda para tolerar enquadramento torto. */
export const REGION = { x: 0.6, y: 0.87, width: 0.44, height: 0.155 };

export function toGray(rgba: ArrayLike<number>, width: number, height: number, channels = 4): Gray {
  const data = new Float32Array(width * height);
  for (let i = 0, j = 0; i < data.length; i++, j += channels) data[i] = 0.299 * rgba[j]! + 0.587 * rgba[j + 1]! + 0.114 * rgba[j + 2]!;
  return { data, width, height };
}

/** Média em volta de cada ponto, com custo que não depende do raio. */
function boxBlur(g: Float32Array, w: number, h: number, r: number): Float32Array {
  const W = w + 1, sum = new Float64Array(W * (h + 1)), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let line = 0;
    for (let x = 0; x < w; x++) sum[(y + 1) * W + x + 1] = sum[y * W + x + 1]! + (line += g[y * w + x]!);
  }
  for (let y = 0; y < h; y++) {
    const a = Math.max(0, y - r) * W, b = Math.min(h, y + r + 1) * W;
    for (let x = 0; x < w; x++) {
      const c = Math.max(0, x - r), d = Math.min(w, x + r + 1);
      out[y * w + x] = (sum[b + d]! - sum[a + d]! - sum[b + c]! + sum[a + c]!) / (((b - a) / W) * (d - c));
    }
  }
  return out;
}

interface Blob { id: number; x0: number; x1: number; y0: number; y1: number; w: number; h: number; area: number }

function findBlobs(on: Uint8Array, w: number, h: number) {
  const label = new Int32Array(w * h), blobs: Blob[] = [], stack: number[] = [];
  for (let i = 0; i < on.length; i++) {
    if (!on[i] || label[i]) continue;
    const id = blobs.length + 1;
    let x0 = w, x1 = 0, y0 = h, y1 = 0, area = 0;
    label[i] = id;
    stack.push(i);
    while (stack.length) {
      const p = stack.pop()!, x = p % w, y = (p - x) / w;
      area++;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
        const q = ny * w + nx;
        if (on[q] && !label[q]) { label[q] = id; stack.push(q); }
      }
    }
    blobs.push({ id, x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, area });
  }
  return { label, blobs };
}

const midY = (b: Blob) => (b.y0 + b.y1) / 2;
const midX = (b: Blob) => (b.x0 + b.x1) / 2;
/** Os selos de raridade são caixas cheias; letras têm muito vazio. */
const isBadge = (b: Blob, cap: number) => b.w > cap * 1.15 && b.area / (b.w * b.h) > 0.62;

/** `g` já deve estar na escala em que as letras têm `cap` pixels. Devolve as linhas candidatas; as falsas não viram código válido depois. */
export function findCodeLines(g: Gray, cap = CAP): CodeLine[] {
  const { data, width: w, height: h } = g;
  // Contraste local: a mesma régua serve para letra clara em fundo escuro, letra escura em amarelo, sombra e reflexo.
  const r = Math.round(cap * 1.1), mean = boxBlur(data, w, h, r), square = new Float32Array(w * h);
  for (let i = 0; i < square.length; i++) square[i] = (data[i]! - mean[i]!) ** 2;
  const variance = boxBlur(square, w, h, r * 2), ink = new Float32Array(w * h);
  const found: CodeLine[] = [];
  for (const sign of [1, -1]) {
    const on = new Uint8Array(w * h);
    for (let i = 0; i < ink.length; i++) {
      ink[i] = Math.min(255, Math.max(0, (sign * (data[i]! - mean[i]!) * 120) / Math.max(9, Math.sqrt(variance[i]!))));
      if (ink[i]! > 110) on[i] = 1;
    }
    const { label, blobs } = findBlobs(on, w, h);
    const letters = blobs.filter((b) => b.h >= cap * 0.62 && b.h <= cap * 1.5 && b.w <= cap * 4.2 && !isBadge(b, cap)).sort((a, b) => a.x0 - b.x0);
    for (const chain of chains(letters, cap)) found.push(cleanLine(chain, blobs, label, ink, w, h, cap));
  }
  return found;
}

/** Junta letras vizinhas de mesma altura e mesma base. */
function chains(letters: Blob[], cap: number): Blob[][] {
  const used = new Set<Blob>(), out: Blob[][] = [];
  for (const first of letters) {
    if (used.has(first)) continue;
    const chain = [first];
    used.add(first);
    for (;;) {
      const last = chain.at(-1)!;
      const next = letters.find((b) => !used.has(b) && b.x0 > last.x0 && b.x0 - last.x1 < cap && b.x0 - last.x1 > -cap * 0.3 && Math.abs(midY(b) - midY(last)) < cap * 0.3 && Math.abs(b.h - last.h) < cap * 0.4);
      if (!next) break;
      chain.push(next);
      used.add(next);
    }
    const width = chain.at(-1)!.x1 - first.x0;
    // De "P-001" a "PRB01-001" com o selo colado.
    if (width >= cap * 2.6 && width <= cap * 12) out.push(chain);
  }
  return out;
}

function cleanLine(chain: Blob[], blobs: Blob[], label: Int32Array, ink: Float32Array, w: number, h: number, cap: number): CodeLine {
  const x0 = chain[0]!.x0, x1 = chain.at(-1)!.x1, n = chain.length;
  // Reta pelos centros das letras, para endireitar carta inclinada.
  const mx = chain.reduce((s, b) => s + midX(b), 0) / n, my = chain.reduce((s, b) => s + midY(b), 0) / n;
  const spread = chain.reduce((s, b) => s + (midX(b) - mx) ** 2, 0);
  const slope = spread ? chain.reduce((s, b) => s + (midX(b) - mx) * (midY(b) - my), 0) / spread : 0;
  const keep = new Set(chain.map((b) => b.id));
  // O hífen e pedaços de letra quebrada são baixos demais para a corrente, mas estão na faixa dela.
  for (const b of blobs) if (b.x0 >= x0 - 2 && b.x1 <= x1 + 2 && b.area > cap * 0.4 && b.h < cap * 1.1 && !isBadge(b, cap) && Math.abs(midY(b) - (my + slope * (midX(b) - mx))) < cap * 0.45) keep.add(b.id);
  const pad = Math.round(cap * 0.6), width = x1 - x0 + 1 + 2 * pad, height = Math.round(cap * 2.2), data = new Uint8ClampedArray(width * height).fill(255);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const sx = x0 + x - pad, sy = Math.round(my + slope * (sx - mx) + y - height / 2);
    if (sx < 1 || sy < 1 || sx >= w - 1 || sy >= h - 1) continue;
    const at = sy * w + sx;
    let near = false; // um ponto de folga preserva a borda suave da letra
    for (let d = -1; d <= 1 && !near; d++) near = keep.has(label[at + d * w - 1]!) || keep.has(label[at + d * w]!) || keep.has(label[at + d * w + 1]!);
    if (near) data[y * width + x] = 255 - ink[at]!;
  }
  return { data, width, height };
}

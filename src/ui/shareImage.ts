import { imageLayout, priceText, type ShareCard } from '../domain/share';

const INK = '#10272f', SOFT = '#4e6871', WATER = '#e4eff2', LAND = '#f2df9e', DEEP = '#12414f';
const font = (size: number, weight = 600) => `${weight} ${size}px "Archivo Variable", system-ui, sans-serif`;

function load(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((done) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // sem isso o navegador não deixa exportar o desenho
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

function fit(c: CanvasRenderingContext2D, text: string, width: number): string {
  if (c.measureText(text).width <= width) return text;
  let t = text;
  while (t && c.measureText(`${t}…`).width > width) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/** Desenha uma página de cartas. Sempre no tema claro: a imagem é para outra pessoa. */
export async function drawCards(cards: ShareCard[], title: string, subtitle: string, footer: string, money: ((v: number) => string) | null): Promise<Blob> {
  const { width, height, margin, boxes } = imageLayout(cards.length, money !== null);
  const [images] = await Promise.all([Promise.all(cards.map((c) => load(c.src))), document.fonts.load(font(40, 750), title)]);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const c = canvas.getContext('2d')!;
  c.fillStyle = WATER;
  c.fillRect(0, 0, width, height);
  c.fillStyle = INK;
  c.font = font(54, 750);
  c.fillText(fit(c, title, width - margin * 2), margin, 88);
  c.fillStyle = SOFT;
  c.font = font(29);
  c.fillText(fit(c, subtitle, width - margin * 2), margin, 134);
  cards.forEach((card, i) => {
    const b = boxes[i]!, img = images[i], { snapshot: s } = card, code = s.code.startsWith('DON') ? 'DON!!' : s.code;
    c.save();
    c.beginPath();
    c.roundRect(b.x, b.y, b.width, b.height, b.width * 0.045);
    c.clip();
    c.fillStyle = '#fff';
    c.fillRect(b.x, b.y, b.width, b.height);
    if (img) c.drawImage(img, b.x, b.y, b.width, b.height);
    else {
      c.fillStyle = SOFT;
      c.font = font(24);
      c.textAlign = 'center';
      c.fillText(fit(c, s.name, b.width - 16), b.x + b.width / 2, b.y + b.height / 2);
    }
    c.restore();
    if (card.quantity > 1) {
      const text = `${card.quantity}x`;
      c.font = font(30, 750);
      const w = c.measureText(text).width + 24;
      c.fillStyle = LAND;
      c.beginPath();
      c.roundRect(b.x + b.width - w - 8, b.y + b.height - 54, w, 46, 9);
      c.fill();
      c.fillStyle = '#4b3a05';
      c.fillText(text, b.x + b.width - w + 4, b.y + b.height - 21);
    }
    c.fillStyle = INK;
    c.font = font(26, 700);
    const top = b.y + b.height + 33;
    c.fillText(code, b.x, top);
    if (s.label) {
      const used = c.measureText(`${code} `).width;
      c.fillStyle = SOFT;
      c.font = font(21, 500);
      if (b.width - used > 40) c.fillText(fit(c, s.label, b.width - used), b.x + used, top);
    }
    if (money) {
      c.fillStyle = card.price === null ? SOFT : DEEP;
      c.font = font(25, 650);
      c.fillText(fit(c, priceText(card, money), b.width), b.x, top + 30);
    }
  });
  c.fillStyle = SOFT;
  c.font = font(21, 500);
  c.fillText(fit(c, footer, width - margin * 2), margin, height - 26);
  return new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('O navegador não gerou a imagem.'))), 'image/jpeg', 0.9));
}

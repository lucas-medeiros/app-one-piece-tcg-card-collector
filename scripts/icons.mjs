// Gera os PNGs do PWA a partir de public/icons/icon.svg.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
const svg = await readFile('public/icons/icon.svg', 'utf8');
const full = Buffer.from(svg.replace(' rx="112"', '')); // iOS e "maskable" recortam os cantos sozinhos
const png = (src, size, name) => sharp(src, { density: 300 }).resize(size, size).png().toFile(`public/icons/${name}.png`);
await Promise.all([png(Buffer.from(svg), 192, 'icon-192'), png(Buffer.from(svg), 512, 'icon-512'), png(full, 512, 'icon-maskable-512'), png(full, 180, 'apple-touch-icon')]);

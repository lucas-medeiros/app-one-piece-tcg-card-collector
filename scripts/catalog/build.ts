import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Manifest } from '../../src/domain/types';
import { sampleCatalog, samplePrices } from '../../src/test/sample';
import { download, normalize } from './tcgcsv';

const { values: args } = parseArgs({ options: { sample: { type: 'boolean', default: false }, out: { type: 'string', default: 'public/catalog' } } });

const { catalog, prices } = args.sample ? { catalog: sampleCatalog, prices: samplePrices } : normalize(await download());

// Uma resposta parcial da fonte não pode substituir um catálogo bom: o deploy falha e a versão anterior continua no ar.
if (!args.sample) {
  const priced = Object.keys(prices.values).length;
  const problems = [
    catalog.printings.length < 7000 && `só ${catalog.printings.length} impressões`,
    catalog.sets.length < 85 && `só ${catalog.sets.length} sets`,
    priced < 6000 && `só ${priced} preços`,
  ].filter(Boolean);
  if (problems.length) throw new Error(`Catálogo incompleto: ${problems.join(', ')}`);
}

const write = async (file: string, data: unknown) => {
  const body = JSON.stringify(data);
  await writeFile(`${args.out}/${file}`, body);
  return { file, hash: createHash('sha256').update(body).digest('hex').slice(0, 16) };
};

await mkdir(args.out, { recursive: true });
const manifest: Manifest = {
  schema: 1,
  source: args.sample ? { name: 'AMOSTRA FICTÍCIA', url: '', sample: true } : { name: 'TCGCSV', url: 'https://tcgcsv.com' },
  sourceUpdatedAt: prices.updatedAt, generatedAt: new Date().toISOString(),
  catalog: await write('catalog.json', catalog), prices: await write('prices.json', prices),
  counts: { sets: catalog.sets.length, cards: catalog.cards.length, printings: catalog.printings.length, priced: Object.keys(prices.values).length },
};
await writeFile(`${args.out}/manifest.json`, JSON.stringify(manifest, null, 2));
console.log(`${manifest.source.name}: ${JSON.stringify(manifest.counts)}`);

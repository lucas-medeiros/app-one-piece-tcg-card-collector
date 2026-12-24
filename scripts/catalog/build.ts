import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import type { Manifest } from '../../src/domain/types';
import { sampleCatalog, sampleFx, sampleHistory, samplePrices } from '../../src/test/sample';
import { downloadRates, latestFx, type DayRate } from './fx';
import { buildHistory, loadDays } from './history';
import { download, normalize } from './tcgcsv';

const { values: args } = parseArgs({ options: { sample: { type: 'boolean', default: false }, out: { type: 'string', default: 'public/catalog' } } });

const { catalog, prices } = args.sample ? { catalog: sampleCatalog, prices: samplePrices } : normalize(await download());

const priced = catalog.printings.filter((p) => prices.values[p.id]).length;

// Uma resposta parcial da fonte não pode substituir um catálogo bom: o deploy falha e a versão anterior continua no ar.
if (!args.sample) {
  const problems = [
    catalog.printings.length < 7000 && `só ${catalog.printings.length} impressões`,
    catalog.sets.length < 85 && `só ${catalog.sets.length} sets`,
    catalog.sealed!.length < 400 && `só ${catalog.sealed!.length} selados`,
    priced < 6000 && `só ${priced} preços`,
  ].filter(Boolean);
  if (problems.length) throw new Error(`Catálogo incompleto: ${problems.join(', ')}`);
}

// Câmbio e histórico são complementos: se faltarem, o app usa o que já tem e a publicação segue.
let rates: DayRate[] = [];
if (!args.sample) rates = await downloadRates(400).catch((e: unknown) => { console.warn(`Câmbio indisponível: ${e instanceof Error ? e.message : e}`); return []; });
const today = prices.updatedAt.slice(0, 10);
const history = args.sample ? sampleHistory : buildHistory(await loadDays(today, prices.values), prices.values, rates);
const fx = args.sample ? sampleFx : latestFx(rates);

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
  ...(history.dates.length > 0 && { history: await write('history.json', history) }), ...(fx && { fx }),
  counts: { sets: catalog.sets.length, cards: catalog.cards.length, printings: catalog.printings.length, priced },
};
await writeFile(`${args.out}/manifest.json`, JSON.stringify(manifest, null, 2));
console.log(`${manifest.source.name}: ${JSON.stringify(manifest.counts)}; histórico: ${history.dates.length} datas; câmbio: ${fx ? `${fx.usdBrl} em ${fx.date}` : 'nenhum'}`);

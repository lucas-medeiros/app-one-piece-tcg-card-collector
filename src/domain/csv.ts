import { CONDITIONS, CURRENCIES, GRADERS, LANGUAGES, type CollectionItem } from './types';
import { defaultPrinting, type CatalogIndex, type Entry } from './catalogIndex';
import { newItem, type ItemDetails } from './collection';
import { parseDecimal } from './money';
import { isGrade, isIsoDate, isQuantity } from './validate';
import { fold, parseCode } from './text';

const COLUMNS = ['id_lote', 'id_impressao', 'codigo', 'nome', 'set', 'variante', 'quantidade', 'idioma', 'acabamento', 'condicao',
  'graduadora', 'nota', 'preco_pago', 'moeda', 'data', 'local', 'observacao', 'valor_atual_brl'] as const;

const quote = (s: string) => (/[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Ponto e vírgula, vírgula decimal e BOM: abre direto no Excel em português. */
export function toCsv(items: CollectionItem[]): string {
  const rows = items.map((i) => [
    i.id, i.printingId, i.snapshot.code, i.snapshot.name, i.snapshot.setCode, i.snapshot.label, String(i.quantity), i.language, i.finish ?? '', i.condition,
    i.grading?.company ?? '', i.grading ? String(i.grading.grade).replace('.', ',') : '',
    i.pricePaid === null ? '' : String(i.pricePaid).replace('.', ','), i.currency, i.acquiredAt ?? '', i.location, i.note,
    i.valueBrl === null ? '' : String(i.valueBrl).replace('.', ','),
  ]);
  return `\uFEFF${[COLUMNS as readonly string[], ...rows].map((r) => r.map(quote).join(';')).join('\r\n')}\r\n`;
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const head = src.split(/\r?\n/, 1)[0] ?? '';
  const sep = head.includes(';') ? ';' : head.includes('\t') ? '\t' : ',';
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export interface CsvImport {
  items: CollectionItem[];
  errors: { line: number; reason: string }[];
  /** Linhas sem variante exata, resolvidas para a versão comum. */
  guessed: { line: number; code: string }[];
}

/**
 * Só "codigo" é obrigatório; o resto tem padrão. Linhas com id_lote conhecido atualizam o lote em vez de duplicar.
 * Quando o id_impressao não está no catálogo, o item entra como está: o snapshot o mantém legível.
 */
export function fromCsv(text: string, index: CatalogIndex, now = new Date().toISOString()): CsvImport {
  const [header, ...rows] = parseCsv(text);
  const out: CsvImport = { items: [], errors: [], guessed: [] };
  const col = new Map((header ?? []).map((h, i) => [fold(h).replace(/ /g, '_'), i]));
  if (!col.has('codigo')) throw new Error('O CSV precisa ter uma coluna "codigo" na primeira linha.');
  const ids = new Set<string>();
  rows.forEach((r, n) => {
    const line = n + 2;
    const get = (k: (typeof COLUMNS)[number]) => (r[col.get(k) ?? -1] ?? '').trim();
    const fail = (reason: string) => { out.errors.push({ line, reason }); };

    const details = parseDetails(get);
    if (typeof details === 'string') return fail(details);
    let id = get('id_lote') || crypto.randomUUID();
    if (ids.has(id)) id = crypto.randomUUID();

    const code = parseCode(get('codigo')) ?? get('codigo');
    const known = index.byId.get(get('id_impressao'));
    let entry: Entry | undefined = known;
    if (!entry && !get('id_impressao')) {
      const all = index.byCode.get(code) ?? [];
      if (!all.length) return fail(`Código "${get('codigo')}" não existe no catálogo`);
      const inSet = get('set') ? all.filter((e) => fold(e.set.code) === fold(get('set'))) : all;
      if (!inSet.length) return fail(`${code} não existe no set "${get('set')}"`);
      const exact = inSet.filter((e) => fold(e.printing.label) === fold(get('variante')));
      if (get('variante') && !exact.length) return fail(`${code} não tem a variante "${get('variante')}"`);
      entry = defaultPrinting(exact.length ? exact : inSet);
      if (!get('variante') && all.length > 1) out.guessed.push({ line, code });
    }
    ids.add(id);
    if (entry) out.items.push(newItem(entry, details, now, id));
    else if (!code || !get('nome')) fail('Impressão fora do catálogo e sem código ou nome');
    else out.items.push({
      ...details, id, printingId: get('id_impressao'), createdAt: now, updatedAt: now,
      snapshot: { code, name: get('nome'), label: get('variante'), setCode: get('set') },
    });
  });
  return out;
}

function parseDetails(get: (k: (typeof COLUMNS)[number]) => string): ItemDetails | string {
  const pick = <T extends string>(list: readonly T[], v: string, fallback: T) => (v === '' ? fallback : list.find((x) => x === v.toUpperCase()));
  const quantity = get('quantidade') === '' ? 1 : Number(get('quantidade'));
  if (!isQuantity(quantity)) return `Quantidade inválida: "${get('quantidade')}"`;
  const language = pick(LANGUAGES, get('idioma'), 'EN');
  if (!language) return `Idioma inválido: "${get('idioma')}" (use EN ou JP)`;
  const condition = pick(CONDITIONS, get('condicao'), 'NM');
  if (!condition) return `Condição inválida: "${get('condicao')}" (use ${CONDITIONS.join(', ')})`;
  const currency = pick(CURRENCIES, get('moeda'), 'BRL');
  if (!currency) return `Moeda inválida: "${get('moeda')}" (use BRL ou USD)`;
  const f = get('acabamento').toLowerCase();
  if (f !== '' && f !== 'normal' && f !== 'foil') return `Acabamento inválido: "${get('acabamento')}"`;
  const pricePaid = get('preco_pago') === '' ? null : parseDecimal(get('preco_pago'));
  if (get('preco_pago') !== '' && pricePaid === null) return `Preço pago inválido: "${get('preco_pago')}"`;
  const valueBrl = get('valor_atual_brl') === '' ? null : parseDecimal(get('valor_atual_brl'));
  if (get('valor_atual_brl') !== '' && valueBrl === null) return `Valor atual inválido: "${get('valor_atual_brl')}"`;
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(get('data'));
  const date = br ? `${br[3]}-${br[2]}-${br[1]}` : get('data');
  if (date !== '' && !isIsoDate(date)) return `Data inválida: "${get('data')}"`;
  let grading: ItemDetails['grading'] = null;
  if (get('graduadora') !== '' || get('nota') !== '') {
    const company = GRADERS.find((g) => g === get('graduadora').toUpperCase());
    const grade = parseDecimal(get('nota'));
    if (!company || grade === null || !isGrade(grade)) return `Graduação inválida: "${get('graduadora')} ${get('nota')}"`;
    grading = { company, grade };
  }
  return { quantity, language, condition, currency, finish: f === '' ? null : f, pricePaid, acquiredAt: date || null, grading, valueBrl, location: get('local'), note: get('observacao') };
}

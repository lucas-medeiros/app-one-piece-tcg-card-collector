import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { hasNews, syncOnce } from '../data/cloudSync';
import { CollectionRepo } from '../data/collectionRepo';
import { CollectionDb } from '../data/db';
import { CloudError, fromBase64, GithubFile, toBase64, type CloudFile } from '../data/github';
import { createBackup, parseBackup } from '../domain/backup';
import { indexCatalog } from '../domain/catalogIndex';
import { newItem } from '../domain/collection';
import { newDeck } from '../domain/deck';
import { changes, fromCloudFile, merge, NO_DATA, normalize, parseRepoName, toCloudFile } from '../domain/merge';
import { DEFAULT_SETTINGS, type CollectionItem, type UserData } from '../domain/types';
import { sampleCatalog } from './sample';

const index = indexCatalog(sampleCatalog);
const entry = (id: string) => index.byId.get(id)!;
const lot = (id: string, quantity: number, at = '2099-01-01', printing = 'x:101'): CollectionItem => ({ ...newItem(entry(printing), { quantity }, at, id), updatedAt: at });
const data = (...items: CollectionItem[]): UserData => ({ ...NO_DATA, items });
const amounts = (d: UserData) => Object.fromEntries(d.items.map((i) => [i.id, i.quantity]));

/** Imita o GitHub: só grava quem leu a versão atual. */
class FakeCloud implements CloudFile {
  text: string | null = null;
  rev = 0;
  writes = 0;
  log: string[] = [];
  beforeWrite: (() => Promise<void>) | null = null;
  check = () => Promise.resolve();
  read = () => Promise.resolve(this.text === null ? null : { sha: `v${this.rev}`, text: this.text });
  write = async (text: string, sha: string | null, message: string) => {
    const hook = this.beforeWrite;
    this.beforeWrite = null;
    await hook?.();
    if (sha !== (this.text === null ? null : `v${this.rev}`)) throw new CloudError('conflict', 'conflito');
    this.text = text;
    this.writes++;
    this.log.push(message);
    return `v${++this.rev}`;
  };
}

describe('junção', () => {
  const base = data(lot('a', 1), lot('b', 1), lot('c', 1));
  it('cada lado muda uma coisa e as duas valem, exclusão inclusive', () => {
    const local = data(lot('a', 5, '2099-01-02'), lot('b', 1), lot('c', 1), lot('d', 1)), remote = data(lot('a', 1), lot('c', 1), lot('e', 2));
    expect(amounts(merge(base, local, remote))).toEqual({ a: 5, c: 1, d: 1, e: 2 });
    expect(merge(base, local, remote)).toEqual(merge(base, remote, local));
  });
  it('no mesmo item, vale a mudança mais recente, dos dois lados', () => {
    const old = data(lot('a', 7, '2099-01-02')), recent = data(lot('a', 9, '2099-01-03'));
    expect(amounts(merge(data(lot('a', 1)), old, recent))).toEqual({ a: 9 });
    expect(amounts(merge(data(lot('a', 1)), recent, old))).toEqual({ a: 9 });
  });
  it('entre alterar e excluir, a alteração fica', () => {
    const changed = data(lot('a', 7, '2099-01-02'));
    expect(amounts(merge(data(lot('a', 1)), changed, NO_DATA))).toEqual({ a: 7 });
    expect(amounts(merge(data(lot('a', 1)), NO_DATA, changed))).toEqual({ a: 7 });
  });
  it('sem estado em comum, soma os dois e não exclui nada', () => expect(amounts(merge(NO_DATA, data(lot('a', 1)), data(lot('b', 2))))).toEqual({ a: 1, b: 2 }));
  it('o retrato de um dia já registrado não conta como mudança', () => {
    const day = (date: string, usd: number) => ({ date, usd, brl: null, costBrl: null, costUsd: null, copies: 1 });
    const from = { ...NO_DATA, days: [day('2099-01-01', 1)] };
    expect(changes(from, { ...NO_DATA, days: [day('2099-01-01', 2)] })).toEqual({ added: 0, changed: 0, removed: 0 });
    expect(changes(from, { ...NO_DATA, days: [day('2099-01-01', 1), day('2099-01-02', 1)] }).added).toBe(1);
  });
});

describe('arquivo da nuvem', () => {
  it('é um backup comum, com um item por linha', () => {
    const d = normalize({ ...data(lot('a', 1), lot('b', 2)), decks: [newDeck('Árvore', 'extra', {}, '2099-01-01', 'd')] });
    const text = toCloudFile(d, DEFAULT_SETTINGS);
    expect(parseBackup(text).data).toEqual(d);
    expect(text.split('\n').filter((l) => l.startsWith('{"id":"a"') || l.startsWith('{"id":"b"'))).toHaveLength(2);
    expect(fromBase64(toBase64(text))).toBe(text);
  });
  it('aceita o nome ou o endereço do repositório', () => {
    for (const s of ['ana/conves-dados', ' https://github.com/ana/conves-dados ', 'github.com/ana/conves-dados.git', 'https://github.com/ana/conves-dados/']) expect(parseRepoName(s)).toBe('ana/conves-dados');
    for (const s of ['', 'ana', 'ana/', 'ana/b/c', 'https://exemplo.com/ana/b', 'ana/..', 'ana/b?x=1']) expect(parseRepoName(s)).toBeNull();
  });
});

describe('dois aparelhos', () => {
  let cloud: FakeCloud, phone: CollectionRepo, laptop: CollectionRepo, n = 0;
  const device = async () => { const r = new CollectionRepo(new CollectionDb(`nuvem-${++n}`)); await r.connectCloud('ana/dados', 'segredo-ficticio'); return r; };
  const total = async (r: CollectionRepo, id: string) => (await r.all()).filter((i) => i.printingId === id).reduce((q, i) => q + i.quantity, 0);
  beforeEach(async () => { cloud = new FakeCloud(); phone = await device(); laptop = await device(); });

  it('o que um cadastra, muda e exclui chega ao outro', async () => {
    await phone.quickAdd(entry('x:101'), 3);
    await phone.saveDeck(newDeck('Deck', 'extra', {}, 'T', 'd'));
    await phone.setManual('x:101', 9);
    await syncOnce(phone, cloud);
    expect((await syncOnce(laptop, cloud)).sent).toBeNull();
    expect(normalize(await laptop.exportAll())).toEqual(normalize(await phone.exportAll()));
    await laptop.quickRemove('x:101');
    await laptop.removeDeck('d');
    await syncOnce(laptop, cloud);
    await syncOnce(phone, cloud);
    expect([await total(phone, 'x:101'), await phone.decks()]).toEqual([2, []]);
  });
  it('venda chega ao outro aparelho, e a nuvem gravada antes de existirem vendas não a apaga', async () => {
    await phone.quickAdd(entry('x:101'), 3);
    await syncOnce(phone, cloud);
    await syncOnce(laptop, cloud);
    // como deixou a versão anterior: arquivo no formato 4 e estado em comum sem a lista de vendas
    const old = JSON.parse(cloud.text!);
    delete old.sales;
    cloud.text = JSON.stringify({ ...old, format: 4 });
    const db = (phone as unknown as { db: CollectionDb }).db, base = (await db.cloud.get('base')) as unknown as { data: { sales?: unknown } };
    delete base.data.sales;
    await db.cloud.put(base as never);
    const lot = (await phone.all())[0]!;
    await phone.sell('card', lot.id, 1, { price: 10, currency: 'BRL', fees: 0, date: '2099-01-02', note: '' }, 5);
    await syncOnce(phone, cloud);
    await syncOnce(laptop, cloud);
    for (const r of [phone, laptop]) expect([await total(r, 'x:101'), (await r.sales()).length]).toEqual([2, 1]);
  });
  it('mudanças feitas ao mesmo tempo, sem internet, somam', async () => {
    await phone.quickAdd(entry('x:101'));
    await syncOnce(phone, cloud);
    await syncOnce(laptop, cloud);
    await phone.quickAdd(entry('x:102'));
    await laptop.quickAdd(entry('x:103'));
    await syncOnce(phone, cloud);
    await syncOnce(laptop, cloud);
    await syncOnce(phone, cloud);
    for (const r of [phone, laptop]) expect([await total(r, 'x:101'), await total(r, 'x:102'), await total(r, 'x:103')]).toEqual([1, 1, 1]);
  });
  it('se o outro grava no meio da rodada, junta de novo em vez de sobrescrever', async () => {
    await phone.quickAdd(entry('x:101'));
    await laptop.quickAdd(entry('x:102'));
    cloud.beforeWrite = async () => { await syncOnce(laptop, cloud); };
    await syncOnce(phone, cloud);
    expect(fromCloudFile(cloud.text!).items).toHaveLength(2);
    expect((await phone.all()).length).toBe(2);
  });
  it('carta cadastrada enquanto a rede responde não se perde', async () => {
    await phone.quickAdd(entry('x:101'));
    cloud.beforeWrite = () => phone.quickAdd(entry('x:101'), 4).then(() => undefined);
    await syncOnce(phone, cloud);
    expect([await total(phone, 'x:101'), await hasNews(phone)]).toEqual([5, true]);
    await syncOnce(phone, cloud);
    expect([fromCloudFile(cloud.text!).items[0]!.quantity, await hasNews(phone)]).toEqual([5, false]);
  });
  it('resposta perdida depois de gravar: a rodada seguinte se acerta', async () => {
    await phone.quickAdd(entry('x:101'), 2);
    await syncOnce(phone, cloud);
    await phone.quickRemove('x:101');
    const { write } = cloud;
    cloud.write = async (...a) => { await write(...a); throw new CloudError('offline', 'caiu'); };
    await expect(syncOnce(phone, cloud)).rejects.toThrow('caiu');
    cloud.write = write;
    expect((await syncOnce(phone, cloud)).sent).toBeNull();
    expect([await total(phone, 'x:101'), cloud.writes]).toEqual([1, 2]);
  });
  it('sem mudança não grava versão nova', async () => {
    await phone.quickAdd(entry('x:101'));
    for (let i = 0; i < 3; i++) await syncOnce(phone, cloud);
    expect([cloud.writes, cloud.log]).toEqual([1, ['Convés: incluídos 1']]);
  });
  it('arquivo apagado no GitHub é refeito, e não apaga a coleção', async () => {
    await phone.quickAdd(entry('x:101'));
    await syncOnce(phone, cloud);
    cloud.text = null;
    await syncOnce(phone, cloud);
    expect([await total(phone, 'x:101'), fromCloudFile(cloud.text!).items.length]).toEqual([1, 1]);
  });
  it.each([['de versão mais nova', '"format": 7', '"format": 99'], ['corrompido', '"quantity":1', '"quantity":-1']])('arquivo %s: nada muda em nenhum lado', async (_, from, to) => {
    await phone.quickAdd(entry('x:101'));
    await syncOnce(phone, cloud);
    const broken = cloud.text = cloud.text!.replace(from, to);
    cloud.rev++;
    await phone.quickAdd(entry('x:102'));
    await expect(syncOnce(phone, cloud)).rejects.toMatchObject({ kind: 'data' });
    expect([cloud.text, (await phone.all()).length]).toEqual([broken, 2]);
  });
  it('ficar só com o do GitHub troca o que há no aparelho e não mexe na nuvem', async () => {
    await phone.quickAdd(entry('x:101'));
    await syncOnce(phone, cloud);
    await laptop.quickAdd(entry('x:102'));
    await laptop.saveDeck(newDeck('Some', 'extra', {}, 'T', 'd'));
    await syncOnce(laptop, cloud, { theirs: true });
    expect([await total(laptop, 'x:101'), await total(laptop, 'x:102'), await laptop.decks(), cloud.writes]).toEqual([1, 0, [], 1]);
  });
  it('desligar mantém as cartas, apaga o token e interrompe a rodada em curso', async () => {
    await laptop.quickAdd(entry('x:102'));
    await syncOnce(laptop, cloud);
    await phone.quickAdd(entry('x:101'));
    cloud.beforeWrite = () => phone.disconnectCloud().then(() => undefined);
    await syncOnce(phone, cloud);
    expect([(await phone.all()).length, await phone.cloudLink(), await phone.cloudBase()]).toEqual([1, null, null]);
  });
  it('o token não entra no backup nem no arquivo da nuvem', async () => {
    await phone.quickAdd(entry('x:101'));
    await syncOnce(phone, cloud);
    expect(JSON.stringify(createBackup(await phone.exportAll(), await phone.settings()))).not.toContain('segredo');
    expect(cloud.text).not.toContain('segredo');
  });
});

describe('cliente do GitHub', () => {
  const answer = (status: number, body: unknown = {}, headers: Record<string, string> = {}) => () => Promise.resolve(new Response(JSON.stringify(body), { status, headers }));
  const file = (request: () => Promise<Response>) => new GithubFile('ana/dados', 't', request as typeof fetch);
  it.each([
    ['público', answer(200, { private: false }), 'public'], ['sem visibilidade na resposta', answer(200, {}), 'public'], ['inexistente', answer(404), 'missing'], ['token recusado', answer(401), 'auth'],
    ['sem permissão', answer(403), 'permission'], ['limite de uso', answer(403, {}, { 'x-ratelimit-remaining': '0' }), 'busy'], ['fora do ar', answer(503), 'busy'], ['sem rede', () => Promise.reject(new TypeError('x')), 'offline'],
  ])('%s', async (_, request, kind) => { await expect(file(request).check()).rejects.toMatchObject({ kind }); });
  it('arquivo ausente é null, e arquivo grande vem pelo blob', async () => {
    expect(await file(answer(404)).read()).toBeNull();
    const seen: string[] = [];
    const big = new GithubFile('ana/dados', 't', ((url: string) => { seen.push(url); return answer(200, url.includes('/blobs/') ? { content: toBase64('olá') } : { sha: 's1', content: '', encoding: 'none' })(); }) as typeof fetch);
    expect(await big.read()).toEqual({ sha: 's1', text: 'olá' });
    expect(seen[1]).toMatch(/\/git\/blobs\/s1$/);
  });
  it('gravar sobre versão antiga é conflito', () => expect(file(answer(409)).write('x', 's', 'm')).rejects.toMatchObject({ kind: 'conflict' }));
});

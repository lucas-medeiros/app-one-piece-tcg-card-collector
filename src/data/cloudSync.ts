import { anyChange, changes, fromCloudFile, merge, NO_DATA, normalize, toCloudFile, type Changes } from '../domain/merge';
import type { UserData } from '../domain/types';
import type { CollectionRepo } from './collectionRepo';
import { CloudError, type CloudFile } from './github';

export interface SyncResult { sent: Changes | null; received: Changes }

const commitMessage = (c: Changes) => `Convés: ${[[c.added, 'incluídos'], [c.changed, 'alterados'], [c.removed, 'excluídos']].filter(([n]) => n).map(([n, t]) => `${t} ${n}`).join(', ') || 'primeira cópia'}`;

function readCloud(text: string): UserData {
  try { return fromCloudFile(text); } catch (e) { throw new CloudError('data', `Não foi possível ler o arquivo do GitHub. ${e instanceof Error ? e.message : ''}`.trim()); }
}

/** Há mudança neste aparelho que ainda não subiu? Evita ir à rede depois de receber. */
export async function hasNews(repo: CollectionRepo): Promise<boolean> {
  const base = await repo.cloudBase();
  return !base || anyChange(changes(base.data, normalize(await repo.exportAll())));
}

/**
 * Uma rodada: lê a nuvem, junta com este aparelho, envia e só então grava aqui.
 * Se algo falhar no meio, a base antiga continua valendo e a próxima rodada chega ao mesmo resultado.
 * `theirs`: descarta o que há neste aparelho e fica com o que está na nuvem. Só na conexão, a pedido da pessoa.
 */
export async function syncOnce(repo: CollectionRepo, cloud: CloudFile, { theirs = false, tries = 4 } = {}): Promise<SyncResult> {
  const [file, base, local] = [await cloud.read(), await repo.cloudBase(), normalize(await repo.exportAll())];
  // Sem arquivo na nuvem não há estado em comum: a base antiga faria tudo parecer excluído do outro lado.
  const remote = !file ? NO_DATA : base?.sha === file.sha ? base.data : readCloud(file.text);
  const merged = theirs && file ? remote : merge(file && base ? base.data : NO_DATA, local, remote);
  const out = changes(remote, merged);
  let sha = file?.sha ?? null, sent: Changes | null = null;
  if (!file || anyChange(out)) {
    try { sha = await cloud.write(toCloudFile(merged, await repo.settings()), sha, commitMessage(out)); } catch (e) {
      if (e instanceof CloudError && e.kind === 'conflict' && tries > 1) return syncOnce(repo, cloud, { theirs, tries: tries - 1 });
      throw e;
    }
    sent = out;
  }
  await repo.receive(local, merged, { sha: sha!, data: sent ? merged : remote });
  return { sent, received: changes(local, merged) };
}

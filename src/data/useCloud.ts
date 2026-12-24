import { useLiveQuery } from 'dexie-react-hooks';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { hasNews, syncOnce, type SyncResult } from './cloudSync';
import type { CollectionRepo } from './collectionRepo';
import { fromCloudFile } from '../domain/merge';
import { CloudError, GithubFile } from './github';

/** Tempo sem mudanças antes de enviar: um pacote de cartas aberto vira um envio, não quinze. */
const QUIET = 8000;

export interface Cloud {
  /** null com a sincronização desligada. O token não sai do banco local. */
  link: { repo: string; lastSyncAt: string | null; error: CloudError['message'] | null } | null;
  busy: boolean;
  /** Parou por algo que só a pessoa resolve, como token vencido. Falta de internet não conta. */
  needsYou: boolean;
  run: () => Promise<void>;
}

/** Sincroniza ao abrir, ao voltar para o app, ao recuperar a internet e pouco depois de cada mudança. */
export function useCloud(repo: CollectionRepo, data: unknown[]): Cloud {
  const link = useLiveQuery(repo.cloudLink, []);
  const [busy, setBusy] = useState(false);
  const running = useRef(false), again = useRef(false), checked = useRef('');

  const run = useCallback(async (onlyIfNews = false) => {
    if (running.current) { again.current = true; return; }
    running.current = true;
    setBusy(true);
    try {
      do {
        again.current = false;
        const done = await withLock(async () => {
          const l = await repo.cloudLink(); // lida já com a vez garantida: a ligação pode ter acabado de mudar
          if (!l || (onlyIfNews && !(await hasNews(repo)))) return false;
          const file = new GithubFile(l.repo, l.token);
          // Uma vez por abertura, confirma que o repositório continua privado antes de enviar qualquer coisa.
          if (checked.current !== l.repo) { await file.check(); checked.current = l.repo; }
          await syncOnce(repo, file);
          return true;
        });
        if (done) await repo.noteCloud({ lastSyncAt: new Date().toISOString(), error: null });
        onlyIfNews = true; // a volta extra só vale se algo mudou durante a rodada
      } while (again.current);
    } catch (e) {
      const kind = e instanceof CloudError ? e.kind : 'data';
      await repo.noteCloud({ error: { kind, message: e instanceof Error ? e.message : String(e) } }).catch(() => undefined);
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, [repo]);

  const on = !!link, ready = data.every((d) => d !== undefined);
  useEffect(() => {
    if (!on) return;
    void run();
    const back = () => void run(document.visibilityState === 'hidden'); // ao sair, só envia o que falta
    const online = () => void run();
    document.addEventListener('visibilitychange', back);
    addEventListener('online', online);
    return () => { document.removeEventListener('visibilitychange', back); removeEventListener('online', online); };
  }, [on, run]);
  useEffect(() => {
    if (!on || !ready) return;
    const t = setTimeout(() => void run(true), QUIET);
    return () => clearTimeout(t);
  }, [on, ready, data, run]);

  const name = link?.repo, lastSyncAt = link?.lastSyncAt ?? null, kind = link?.error?.kind, message = link?.error?.message ?? null;
  return useMemo(() => ({
    link: name ? { repo: name, lastSyncAt, error: message } : null, busy, run: () => run(),
    needsYou: !!kind && !['offline', 'busy', 'conflict'].includes(kind),
  }), [name, lastSyncAt, kind, message, busy, run]);
}

/** Duas abas do app não sincronizam ao mesmo tempo. */
export const withLock = <T,>(work: () => Promise<T>): Promise<T> => (navigator.locks ? navigator.locks.request('conves-nuvem', work) as Promise<T> : work());

/** O que já existe na nuvem, para a pessoa decidir como juntar. null: ainda não há nada, ou este aparelho já estava ligado a ela. */
export async function inspect(repo: CollectionRepo, name: string, token: string): Promise<{ copies: number; decks: number } | null> {
  const cloud = new GithubFile(name, token);
  await cloud.check();
  const file = await cloud.read();
  if (!file || ((await repo.cloudLink())?.repo === name && (await repo.cloudBase()))) return null;
  try {
    const d = fromCloudFile(file.text);
    return { copies: d.items.reduce((n, i) => n + i.quantity, 0), decks: d.decks.length };
  } catch (e) { throw new CloudError('data', `O arquivo que está nesse repositório não pôde ser lido. ${e instanceof Error ? e.message : ''}`.trim()); }
}

/** Primeira ligação: confere tudo e faz a primeira rodada. Se falhar, nada fica gravado. */
export async function connect(repo: CollectionRepo, name: string, token: string, theirs: boolean): Promise<SyncResult> {
  const file = new GithubFile(name, token);
  await file.check();
  return withLock(async () => {
    const link = await repo.cloudLink(), base = await repo.cloudBase();
    await repo.connectCloud(name, token);
    try {
      const r = await syncOnce(repo, file, { theirs });
      await repo.noteCloud({ lastSyncAt: new Date().toISOString() });
      return r;
    } catch (e) {
      await repo.restoreCloud(link, base);
      throw e;
    }
  });
}

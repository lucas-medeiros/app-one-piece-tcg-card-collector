import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { indexCatalog, type CatalogIndex } from '../domain/catalogIndex';
import { groupOwned, type Owned } from '../domain/collection';
import { DEFAULT_SETTINGS, type CollectionItem, type Settings } from '../domain/types';
import { StaticCatalogSource } from './catalogSource';
import { CollectionRepo } from './collectionRepo';
import { catalogDb, collectionDb, type StoredCatalog } from './db';
import { isStale, syncCatalog } from './sync';

const source = new StaticCatalogSource('./catalog/');
export const repo = new CollectionRepo(collectionDb);

export interface AppState {
  index: CatalogIndex;
  stored: StoredCatalog;
  items: CollectionItem[];
  owned: Map<string, Owned>;
  ownedIds: ReadonlySet<string>;
  settings: Settings;
  sync: { busy: boolean; error: string | null; run: () => Promise<void> };
}

const Ctx = createContext<AppState | null>(null);
export const useApp = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp fora do AppProvider');
  return v;
};

export function AppProvider({ children, fallback }: { children: ReactNode; fallback: (s: { error: string | null; retry: () => void }) => ReactNode }) {
  const [stored, setStored] = useState<StoredCatalog | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);

  const run = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      const r = await syncCatalog(catalogDb, source);
      // Sem mudança, mantém os objetos atuais para não reindexar nem redesenhar tudo.
      setStored((old) => (old && !r.changed ? { ...old, checkedAt: r.stored.checkedAt } : r.stored));
    } catch (e) {
      setError(navigator.onLine ? (e instanceof Error ? e.message : String(e)) : 'Sem internet.');
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const local = await catalogDb.snapshots.get('current').catch(() => undefined);
      if (local) setStored(local);
      if (!local || isStale(local)) await run();
    })();
  }, [run]);

  const items = useLiveQuery(repo.all, []);
  const settings = useLiveQuery(repo.settings, []);

  const catalog = stored?.catalog;
  const index = useMemo(() => (catalog ? indexCatalog(catalog) : null), [catalog]);
  const owned = useMemo(() => groupOwned(items ?? []), [items]);
  const value = useMemo(
    () => (index && stored && items && settings ? { index, stored, items, owned, ownedIds: new Set(owned.keys()), settings, sync: { busy, error, run } } : null),
    [index, stored, items, owned, settings, busy, error, run],
  );

  useTheme(settings?.theme ?? DEFAULT_SETTINGS.theme);
  if (!value) return fallback({ error, retry: run });
  return <Ctx value={value}>{children}</Ctx>;
}

function useTheme(theme: Settings['theme']) {
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const mode = theme === 'auto' ? (dark.matches ? 'dark' : 'light') : theme;
      document.documentElement.dataset.theme = mode;
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', mode === 'dark' ? '#0B1A20' : '#E4EFF2');
    };
    apply();
    dark.addEventListener('change', apply);
    return () => dark.removeEventListener('change', apply);
  }, [theme]);
}

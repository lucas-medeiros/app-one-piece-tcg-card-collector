import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { indexCatalog, type CatalogIndex } from '../domain/catalogIndex';
import { groupOwned, type Owned } from '../domain/collection';
import { DEFAULT_SETTINGS, type Binder, type CollectionItem, type Deck, type Match, type Opening, type PriceHistory, type Sale, type SealedItem, type Settings, type WishlistItem } from '../domain/types';
import { ownedPerCode } from '../domain/deck';
import { portfolioDay, pricingFor, targetHit, type Pricing } from '../domain/value';
import { StaticCatalogSource } from './catalogSource';
import { CollectionRepo } from './collectionRepo';
import { useCloud, type Cloud } from './useCloud';
import { catalogDb, collectionDb, type StoredCatalog } from './db';
import { isStale, syncCatalog, syncHistory } from './sync';

const source = new StaticCatalogSource('./catalog/');
export const repo = new CollectionRepo(collectionDb);

export interface AppState {
  index: CatalogIndex;
  stored: StoredCatalog;
  items: CollectionItem[];
  owned: Map<string, Owned>;
  ownedIds: ReadonlySet<string>;
  sealed: SealedItem[];
  wishlist: WishlistItem[];
  /** Desejos cujo preço chegou ao alvo. */
  hits: ReadonlySet<string>;
  binders: Binder[];
  decks: Deck[];
  matches: Match[];
  sales: Sale[];
  openings: Opening[];
  /** Cópias por código, somando as variantes. */
  ownedByCode: ReadonlyMap<string, number>;
  pricing: Pricing;
  settings: Settings;
  sync: { busy: boolean; error: string | null; run: () => Promise<void> };
  cloud: Cloud;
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
      setStored((old) => (old && !r.changed ? { ...old, manifest: r.stored.manifest, checkedAt: r.stored.checkedAt } : r.stored));
      void syncHistory(catalogDb, source, r.stored.manifest).catch(() => undefined); // tenta de novo na próxima verificação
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
  const sealed = useLiveQuery(repo.sealed, []);
  const wishlist = useLiveQuery(repo.wishlist, []);
  const binders = useLiveQuery(repo.binders, []);
  const decks = useLiveQuery(repo.decks, []);
  const matches = useLiveQuery(repo.matches, []);
  const sales = useLiveQuery(repo.sales, []);
  const openings = useLiveQuery(repo.openings, []);
  const manual = useLiveQuery(repo.manual, []);

  const cloud = useCloud(repo, useMemo(() => [items, sealed, wishlist, binders, decks, matches, sales, openings, manual], [items, sealed, wishlist, binders, decks, matches, sales, openings, manual]));

  const catalog = stored?.catalog;
  const index = useMemo(() => (catalog ? indexCatalog(catalog) : null), [catalog]);
  const owned = useMemo(() => groupOwned(items ?? []), [items]);
  const prices = stored?.prices, fx = stored?.manifest.fx?.usdBrl;
  const usdBrl = settings?.usdBrl, currency = settings?.currency;
  const pricing = useMemo(
    () => (prices && manual && currency ? pricingFor(prices, new Map(manual.map((m) => [m.id, m.brl])), usdBrl ?? fx ?? null, currency) : null),
    [prices, manual, usdBrl, fx, currency],
  );
  const value = useMemo(
    () => (index && stored && items && settings && sealed && wishlist && binders && decks && matches && sales && openings && pricing ? {
      index, stored, items, owned, ownedIds: new Set(owned.keys()), settings, sealed, wishlist, binders, decks, matches, sales, openings, pricing, ownedByCode: ownedPerCode(index, owned),
      hits: new Set(wishlist.filter((w) => targetHit(pricing, w)).map((w) => w.printingId)), sync: { busy, error, run }, cloud,
    } : null),
    [index, stored, items, owned, settings, sealed, wishlist, binders, decks, matches, sales, openings, pricing, busy, error, run, cloud],
  );
  useDailySnapshot(pricing, items, sealed);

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

/** Guarda o retrato do dia quando a coleção ou os preços mudam. Espera um instante para não gravar a cada toque. */
function useDailySnapshot(pricing: Pricing | null, items: CollectionItem[] | undefined, sealed: SealedItem[] | undefined) {
  useEffect(() => {
    if (!pricing || !items || !sealed) return;
    const t = setTimeout(() => {
      void (async () => {
        const day = portfolioDay(localDate(), pricing, items, sealed);
        // Coleção vazia só é registrada se antes havia algo: senão o gráfico começaria com zeros.
        if (day.copies || (await collectionDb.days.count())) await repo.saveDay(day);
      })();
    }, 800);
    return () => clearTimeout(t);
  }, [pricing, items, sealed]);
}

export function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** undefined enquanto lê; null quando ainda não foi baixado. */
export const useHistoryFile = (): PriceHistory | null | undefined =>
  useLiveQuery(async () => (await catalogDb.history.get('current'))?.history ?? null, []);

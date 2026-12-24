import '@fontsource-variable/archivo/wdth.css';
import './styles.css';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, NavLink, Route, Routes, useLocation } from 'react-router';
import { AppProvider } from './data/store';
import { BulkPage } from './pages/BulkPage';
import { CollectionPage } from './pages/CollectionPage';
import { SearchPage } from './pages/SearchPage';
import { DonPage, SetPage } from './pages/SetPage';
import { SetsPage } from './pages/SetsPage';
import { SettingsPage } from './pages/SettingsPage';
import { Toaster } from './ui/bits';
import { CardSheet } from './ui/CardSheet';
import { Icon } from './ui/Icon';

const NAV = [['/', 'Sets', 'sets'], ['/cartas', 'Cartas', 'search'], ['/colecao', 'Coleção', 'collection'], ['/ajustes', 'Ajustes', 'settings']] as const;

/** Cada tela volta à posição em que foi deixada; abrir uma carta não conta como troca de tela. */
const positions = new Map<string, number>();
function useScrollMemory() {
  const { pathname } = useLocation();
  useEffect(() => {
    scrollTo(0, positions.get(pathname) ?? 0);
    const save = () => positions.set(pathname, scrollY);
    addEventListener('scroll', save, { passive: true });
    return () => removeEventListener('scroll', save);
  }, [pathname]);
}

function Shell() {
  useScrollMemory();
  const { pathname } = useLocation();
  return (
    <>
      <nav className="nav" aria-label="Principal">{NAV.map(([to, text, icon]) => {
        const inside = (to === '/' && /^\/(sets|don)/.test(pathname)) || (to === '/colecao' && pathname === '/lote');
        return <NavLink key={to} to={to} end className={({ isActive }) => (isActive || inside ? 'on' : '')}><Icon name={icon} />{text}</NavLink>;
      })}</nav>
      <Routes>
        <Route path="/" element={<SetsPage />} />
        <Route path="/sets/:id" element={<SetPage />} />
        <Route path="/don" element={<DonPage />} />
        <Route path="/cartas" element={<SearchPage />} />
        <Route path="/colecao" element={<CollectionPage />} />
        <Route path="/lote" element={<BulkPage />} />
        <Route path="/ajustes" element={<SettingsPage />} />
        <Route path="*" element={<SetsPage />} />
      </Routes>
      <CardSheet />
      <Toaster />
    </>
  );
}

const Loading = ({ error, retry }: { error: string | null; retry: () => void }) => (
  <main className="loading">
    <h1>Convés</h1>
    {error ? <><p>Não foi possível baixar o catálogo. {error}</p><p className="hint">Na primeira vez é preciso ter internet. Depois o app funciona sem ela.</p><button type="button" className="btn primary" onClick={retry}>Tentar de novo</button></>
      : <p>Preparando o catálogo…</p>}
  </main>
);

void navigator.storage?.persist?.();
history.scrollRestoration = 'manual';
createRoot(document.getElementById('root')!).render(<StrictMode><HashRouter><AppProvider fallback={(s) => <Loading {...s} />}><Shell /></AppProvider></HashRouter></StrictMode>);

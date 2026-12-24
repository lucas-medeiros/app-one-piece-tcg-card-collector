import { NavLink } from 'react-router';
import { useApp } from '../data/store';

export function CollectionNav() {
  const { hits } = useApp();
  return (
    <nav className="subnav" aria-label="Partes da coleção">
      {([['/colecao', 'Cartas'], ['/pastas', 'Pastas'], ['/selados', 'Selados'], ['/desejos', 'Desejos'], ['/trocas', 'Trocas']] as const).map(([to, text]) => (
        <NavLink key={to} to={to} className={({ isActive }) => (isActive ? 'on' : '')}>{text}{to === '/desejos' && hits.size > 0 && <span className="badge">{hits.size}<span className="sr"> no preço-alvo</span></span>}</NavLink>
      ))}
    </nav>
  );
}

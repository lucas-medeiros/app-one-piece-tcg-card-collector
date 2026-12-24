import { useMemo, useState } from 'react';
import { changeCopies, deckPool, deckTotal, DECK_SIZE, LAST_COST, maxCopies, NO_POOL_FILTER, quantityIn, type PoolFilter } from '../domain/deck';
import { defaultPrinting, imageUrl } from '../domain/catalogIndex';
import { inStandard, REGULATION, type Format } from '../domain/regulation';
import { fold, foldCode } from '../domain/text';
import type { Card, Deck } from '../domain/types';
import { localDate, repo, useApp } from '../data/store';
import { CardImage } from './CardGrid';
import { Icon } from './Icon';
import { COLOR, plural } from './labels';
import { Sheet } from './Sheet';
import { useCardParam } from './useCardParam';

const PAGE = 60;

/** A variante mostrada para um código: uma que o usuário tem, senão a comum. */
export function useArt() {
  const { index, ownedIds } = useApp();
  return (code: string) => {
    const all = index.byCode.get(code) ?? [];
    const e = all.find((x) => ownedIds.has(x.printing.id)) ?? defaultPrinting(all);
    return { id: e?.printing.id ?? null, src: e ? imageUrl(index.catalog, e.printing, 'small') : null };
  };
}

export function CopiesStepper({ deck, card }: { deck: Deck; card: { code: string; name: string } }) {
  const { index } = useApp();
  const n = quantityIn(deck, card.code), max = maxCopies(index.byCode.get(card.code)?.[0]?.card);
  const change = (by: number) => void repo.editDeck(deck.id, (d) => changeCopies(d, card, by, max));
  return (
    <div className="stepper" data-empty={n === 0}>
      {n > 0 && <><button type="button" aria-label={`Tirar uma ${card.code} ${card.name}`} onClick={() => change(-1)}><Icon name="minus" /></button><output aria-label={`${n} no deck`}>{n}</output></>}
      <button type="button" aria-label={`Pôr ${card.code} ${card.name}`} disabled={n >= max} onClick={() => change(1)}><Icon name="plus" /></button>
    </div>
  );
}

function More({ shown, total, onMore }: { shown: number; total: number; onMore: () => void }) {
  return shown < total ? <button type="button" className="btn" onClick={onMore}>Mostrar mais {Math.min(PAGE, total - shown)}</button> : null;
}

const Search = ({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) => (
  <div className="search"><label><Icon name="search" /><input type="search" placeholder={placeholder} aria-label="Buscar carta" value={value} autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => onChange(e.target.value)} /></label></div>
);

export function DeckPicker({ deck, onClose }: { deck: Deck; onClose: () => void }) {
  const { index, ownedByCode } = useApp();
  const { open } = useCardParam();
  const art = useArt();
  const [f, setF] = useState<PoolFilter>(NO_POOL_FILTER);
  const [limit, setLimit] = useState(PAGE);
  // Só o Leader e o formato mudam o que é permitido; mexer nas cópias não refaz a busca.
  const { leader, format } = deck;
  const pool = useMemo(() => deckPool({ ...deck, leader, format }, index, f, ownedByCode, { today: localDate() }), [leader?.code, format, index, f, ownedByCode]);
  const set = (patch: Partial<PoolFilter>) => { setF({ ...f, ...patch }); setLimit(PAGE); };
  const num = (v: string) => (v === '' ? null : Number(v));
  const total = deckTotal(deck);
  return (
    <Sheet title={`Adicionar cartas (${total}/${DECK_SIZE})`} onClose={onClose} footer={<button type="button" className="btn primary" onClick={onClose}>Voltar ao deck</button>}>
      <Search value={f.query} onChange={(query) => set({ query })} placeholder="Nome, código, efeito ou característica" />
      <div className="pool-filters">
        <select aria-label="Tipo" value={f.type ?? ''} onChange={(e) => set({ type: (e.target.value || null) as PoolFilter['type'] })}><option value="">Tipo</option><option>Character</option><option>Event</option><option>Stage</option></select>
        <select aria-label="Custo" value={f.cost ?? ''} onChange={(e) => set({ cost: num(e.target.value) })}><option value="">Custo</option>{Array.from({ length: LAST_COST + 1 }, (_, i) => <option key={i} value={i}>Custo {i}{i === LAST_COST && ' ou mais'}</option>)}</select>
        <select aria-label="Counter" value={f.counter ?? ''} onChange={(e) => set({ counter: num(e.target.value) })}><option value="">Counter</option><option value="2000">+2000</option><option value="1000">+1000</option><option value="0">Sem counter</option></select>
      </div>
      <label className="check"><input type="checkbox" checked={f.ownedOnly} onChange={(e) => set({ ownedOnly: e.target.checked })} />Só as que tenho</label>
      <p className="hint">{plural(pool.length, 'carta permitida', 'cartas permitidas')} neste deck. Toque na arte para ler a carta.</p>
      <div className="picker pool">{pool.slice(0, limit).map((c) => {
        const a = art(c.code), have = ownedByCode.get(c.code) ?? 0;
        return <article key={c.code}><button type="button" className="tile-art" aria-label={`Abrir ${c.code} ${c.name}`} onClick={() => a.id && open(a.id)}><CardImage src={a.src} name={c.name} code={c.code} /></button>
          <small><b>{c.code}</b>{have > 0 ? ` tenho ${have}` : ''}</small><CopiesStepper deck={deck} card={c} /></article>;
      })}</div>
      <More shown={limit} total={pool.length} onMore={() => setLimit(limit + PAGE)} />
    </Sheet>
  );
}

export function LeaderPicker({ format, onPick, onClose }: { format: Format; onPick: (c: Card) => void; onClose: () => void }) {
  const { index, ownedByCode } = useApp();
  const art = useArt();
  const [query, setQuery] = useState('');
  const [colors, setColors] = useState<string[]>([]);
  const [limit, setLimit] = useState(PAGE);
  const today = localDate();
  const leaders = useMemo(() => index.catalog.cards.filter((c) => c.type === 'Leader' && index.byCode.has(c.code) && !REGULATION.banned.includes(c.code) && (format === 'extra' || inStandard(c.code, today) !== false))
    .sort((a, b) => Number(ownedByCode.has(b.code)) - Number(ownedByCode.has(a.code)) || a.name.localeCompare(b.name) || a.code.localeCompare(b.code)), [index, format, ownedByCode, today]);
  const words = fold(query).split(' ').filter(Boolean), code = foldCode(query);
  const found = leaders.filter((c) => colors.every((x) => c.colors.includes(x)) && (words.every((w) => ` ${fold(`${c.name} ${c.traits.join(' ')}`)}`.includes(` ${w}`)) || (/\d/.test(code) && foldCode(c.code).includes(code))));
  return (
    <Sheet title="Escolher Leader" onClose={onClose}>
      <Search value={query} onChange={(q) => { setQuery(q); setLimit(PAGE); }} placeholder="Nome, código ou característica" />
      <div className="chips">{Object.keys(COLOR).map((c) => <button key={c} type="button" data-color={c} aria-pressed={colors.includes(c)} onClick={() => setColors(colors.includes(c) ? colors.filter((x) => x !== c) : [...colors, c])}>{COLOR[c]}</button>)}</div>
      <p className="hint">{plural(found.length, 'Leader permitido', 'Leaders permitidos')} no {format === 'standard' ? 'Standard' : 'Extra'}. Os que você tem vêm primeiro.</p>
      <div className="picker">{found.slice(0, limit).map((c) => <button key={c.code} type="button" onClick={() => onPick(c)}>
        <span className="tile-art"><CardImage src={art(c.code).src} name={c.name} code={c.code} /></span><small><b>{c.code}</b>{ownedByCode.has(c.code) && ' tenho'}<br />{c.name}</small></button>)}</div>
      <More shown={limit} total={found.length} onMore={() => setLimit(limit + PAGE)} />
    </Sheet>
  );
}

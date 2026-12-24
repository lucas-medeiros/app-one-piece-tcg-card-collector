import { useMemo, useState } from 'react';
import { imageUrl, type Entry } from '../domain/catalogIndex';
import { formatMoney, priceOf, toPreferred } from '../domain/money';
import { repo, useApp } from '../data/store';
import { CardImage } from './CardGrid';
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import { COLOR, date, TYPE, VARIANT } from './labels';
import { LotEditor, lotSummary } from './LotForm';
import { toast } from './bits';
import { useCardParam } from './useCardParam';

export function CardSheet() {
  const { id, close, swap } = useCardParam();
  const { index, owned } = useApp();
  if (!id) return null;
  const entry = index.byId.get(id);
  if (!entry) return <Orphan id={id} name={owned.get(id)?.lots[0]?.snapshot.name} onClose={close} />;
  return <Detail key={entry.card.code} entry={entry} onClose={close} onSwap={swap} />;
}

export function usePlaces() {
  const { items } = useApp();
  return useMemo(() => [...new Set(items.map((i) => i.location).filter(Boolean))].sort((a, b) => a.localeCompare(b)), [items]);
}

function Detail({ entry, onClose, onSwap }: { entry: Entry; onClose: () => void; onSwap: (id: string) => void }) {
  const { index, stored } = useApp();
  const { card: c, printing: p, set } = entry;
  const variants = index.byCode.get(c.code) ?? [entry];
  const facts: [string, string | number | null][] = [
    ['Tipo', TYPE[c.type]], ['Cor', c.colors.map((x) => COLOR[x] ?? x).join(' / ') || null],
    c.type === 'Leader' ? ['Vida', c.life] : ['Custo', c.cost], ['Power', c.power], ['Counter', c.counter],
    ['Atributo', c.attributes.join(' / ') || null], ['Característica', c.traits.join(' / ') || null], ['Raridade', p.rarity],
  ];
  return (
    <Sheet title={c.name} onClose={onClose}>
      <div className="detail">
        <div className="detail-art"><CardImage eager src={imageUrl(index.catalog, p, 'large')} name={c.name} code={c.code} /></div>
        <div className="detail-info">
          <p className="detail-id"><b>{c.numbered ? c.code : 'Sem código impresso'}</b> {p.label || VARIANT[p.kind]}<br /><span>{set.code} {set.name}, {date(set.releaseDate)}</span></p>
          <PriceLine entry={entry} />
          <Lots key={p.id} entry={entry} />
          {variants.length > 1 && <section>
            <h3>{variants.length} variantes deste código</h3>
            <ul className="variants">{variants.map((v) => <VariantButton key={v.printing.id} entry={v} active={v === entry} onPick={onSwap} />)}</ul>
          </section>}
          <section>
            <h3>Dados da carta</h3>
            <dl className="facts">{facts.filter(([, v]) => v !== null).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {c.text && <p className="card-text">{c.text}</p>}
          </section>
          <p className="fine">Dados e imagem: {stored.manifest.source.name}. Conteúdo da carta em inglês, como impresso.</p>
        </div>
      </div>
    </Sheet>
  );
}

export function useMoney() {
  const { stored, settings } = useApp();
  return (id: string, finish: 'normal' | 'foil' | null = null) => {
    const usd = priceOf(stored.prices, id, finish);
    if (usd === null) return null;
    const m = toPreferred(usd, settings.currency, settings.usdBrl);
    return { main: formatMoney(m.value, m.currency), usd: m.currency === 'USD' ? null : formatMoney(usd, 'USD') };
  };
}

function PriceLine({ entry }: { entry: Entry }) {
  const { stored, settings } = useApp();
  const money = useMoney();
  const { id, finishes } = entry.printing;
  const rows = finishes.length > 1 ? finishes.map((f) => [f === 'foil' ? 'Foil' : 'Normal', money(id, f)] as const) : [['', money(id)] as const];
  if (rows.every(([, m]) => !m)) return <p className="price none">Sem preço de mercado na fonte.</p>;
  return (
    <div className="price">
      {rows.map(([k, m]) => m && <p key={k}><b>{m.main}</b> {k} {m.usd && <span>({m.usd})</span>}</p>)}
      <small>{stored.prices.source}, {date(stored.prices.updatedAt)}. Vale para a versão em inglês, sem distinguir condição.
        {settings.currency === 'BRL' && !settings.usdBrl && ' Informe o câmbio em Ajustes para ver em reais.'}</small>
    </div>
  );
}

function VariantButton({ entry, active, onPick }: { entry: Entry; active: boolean; onPick: (id: string) => void }) {
  const { index, owned } = useApp();
  const money = useMoney()(entry.printing.id);
  const n = owned.get(entry.printing.id)?.total ?? 0;
  return (
    <li><button type="button" aria-current={active} onClick={() => onPick(entry.printing.id)}>
      <span className="variant-art"><CardImage src={imageUrl(index.catalog, entry.printing, 'small')} name={entry.card.name} code={entry.card.code} />{n > 0 && <em>{n}</em>}</span>
      <span>{entry.printing.label || VARIANT[entry.printing.kind]}</span><small>{entry.set.code}</small><small>{money?.main ?? 'Sem preço'}</small>
    </button></li>
  );
}

function Lots({ entry }: { entry: Entry }) {
  const { owned } = useApp();
  const places = usePlaces();
  const lots = owned.get(entry.printing.id)?.lots ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const finishes = entry.printing.finishes;
  const total = lots.reduce((n, l) => n + l.quantity, 0);
  return (
    <section className="lots">
      <h3>{total ? `Você tem ${total}` : 'Você ainda não tem esta'}</h3>
      {lots.length > 0 && <ul>{lots.map((l) => (
        <li key={l.id}>{editing === l.id
          ? <LotEditor initial={l} finishes={finishes} places={places} onCancel={() => setEditing(null)}
              onSave={(d) => { void repo.update(l.id, d).then(() => { setEditing(null); toast('Lote atualizado'); }); }}
              onDelete={() => { void repo.remove(l.id).then(() => { setEditing(null); toast('Lote excluído'); }); }} />
          : <button type="button" className="lot" onClick={() => setEditing(l.id)}><b>{l.quantity}x</b><span>{lotSummary(l)}{l.note && <small>{l.note}</small>}</span><u>Editar</u></button>}</li>
      ))}</ul>}
      {editing === 'new'
        ? <LotEditor finishes={finishes} places={places} onCancel={() => setEditing(null)} onSave={(d) => { void repo.add(entry, d).then(() => { setEditing(null); toast('Cópias adicionadas'); }); }} />
        : <div className="actions">
            <button type="button" className="btn primary" onClick={() => void repo.quickAdd(entry)}><Icon name="plus" />Adicionar 1</button>
            <button type="button" className="btn" onClick={() => setEditing('new')}>Adicionar com detalhes</button>
          </div>}
    </section>
  );
}

/** Impressão que saiu do catálogo: os dados do usuário continuam acessíveis. */
function Orphan({ id, name, onClose }: { id: string; name: string | undefined; onClose: () => void }) {
  const { owned } = useApp();
  const lots = owned.get(id)?.lots ?? [];
  return (
    <Sheet title={name ?? 'Carta não encontrada'} onClose={onClose}>
      <p>{lots.length ? 'Esta impressão não está no catálogo atual. Suas cópias continuam guardadas:' : 'Esta carta não está no catálogo.'}</p>
      <ul className="lots">{lots.map((l) => <li key={l.id} className="lot"><b>{l.quantity}x</b><span>{l.snapshot.code} {l.snapshot.label} · {lotSummary(l)}<small>{l.note}</small></span></li>)}</ul>
    </Sheet>
  );
}

import { useMemo, useState } from 'react';
import { imageUrl, type Entry } from '../domain/catalogIndex';
import { priceSeries } from '../domain/value';
import { repo, useApp, useHistoryFile } from '../data/store';
import { CardImage } from './CardGrid';
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import { COLOR, date, PRIORITY, TYPE, VARIANT, wishTarget } from './labels';
import { LotEditor, lotSummary } from './LotForm';
import { Segmented, toast } from './bits';
import { LineChart } from './LineChart';
import { ManualPrice } from './ManualPrice';
import { useCardParam } from './useCardParam';
import { SaleForm } from './SaleForm';
import { useMoney } from './useMoney';
import { WishForm } from './WishForm';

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
          <PriceLine key={`p${p.id}`} entry={entry} />
          <Lots key={p.id} entry={entry} />
          <Wish key={`w${p.id}`} entry={entry} />
          <PastPrices key={`h${p.id}`} entry={entry} />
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

function PriceLine({ entry }: { entry: Entry }) {
  const { stored, pricing, settings } = useApp();
  const { priceOf, fx, fixedRate } = useMoney();
  const { id, finishes } = entry.printing;
  const manual = pricing.manual.has(id);
  const rows = finishes.length > 1 && !manual ? finishes.map((f) => [f === 'foil' ? 'Foil' : 'Normal', priceOf(id, f)] as const) : [['', priceOf(id)] as const];
  const none = rows.every(([, m]) => !m);
  return (
    <div className="price">
      {none ? <p className="none">Sem preço de mercado na fonte.</p> : rows.map(([k, m]) => m && <p key={k}><b>{m.text}</b> {k} {m.usd && <span>({m.usd})</span>}</p>)}
      {manual ? <small>Preço informado por você.</small> : !none && <small>
        {stored.prices.source}, {date(stored.prices.updatedAt)}. Vale para a versão em inglês, sem distinguir condição.
        {pricing.currency === 'BRL' && (fixedRate ? ' Câmbio informado por você.' : fx && ` Câmbio de ${date(fx.date)} (${fx.source}).`)}
        {settings.currency === 'BRL' && !pricing.rate && ' Sem câmbio disponível: informe um em Ajustes para ver em reais.'}</small>}
      <ManualPrice id={id} />
    </div>
  );
}

function PastPrices({ entry }: { entry: Entry }) {
  const { pricing } = useApp();
  const { format, axis, fixedRate } = useMoney();
  const history = useHistoryFile();
  const { id, finishes } = entry.printing;
  const [finish, setFinish] = useState(finishes[0] ?? null);
  const points = useMemo(() => (history ? priceSeries(pricing, history, id, finish, fixedRate) : []), [history, pricing, id, finish, fixedRate]);
  if (points.length < 2) return null;
  return (
    <section>
      <h3>Preço de mercado no último ano</h3>
      {finishes.length > 1 && <Segmented label="Acabamento" value={finish!} options={finishes.map((f) => [f, f === 'foil' ? 'Foil' : 'Normal'] as const)} onChange={setFinish} />}
      <LineChart points={points} label="Preço de mercado" format={format} axis={axis} />
    </section>
  );
}

function Wish({ entry }: { entry: Entry }) {
  const { wishlist, hits } = useApp();
  const [open, setOpen] = useState(false);
  const w = wishlist.find((x) => x.printingId === entry.printing.id);
  if (open) return <section><h3>Desejo</h3><WishForm entry={entry} onDone={() => setOpen(false)} /></section>;
  return (
    <section>
      {w ? <button type="button" className="lot" onClick={() => setOpen(true)}><Icon name="heart" /><span>Na lista de desejos, prioridade {PRIORITY[w.priority].toLowerCase()}<small>{wishTarget(w, hits.has(w.printingId))}</small></span><u>Editar</u></button>
        : <button type="button" className="btn" onClick={() => setOpen(true)}><Icon name="heart" />Quero esta carta</button>}
    </section>
  );
}

function VariantButton({ entry, active, onPick }: { entry: Entry; active: boolean; onPick: (id: string) => void }) {
  const { index, owned } = useApp();
  const money = useMoney().priceOf(entry.printing.id);
  const n = owned.get(entry.printing.id)?.total ?? 0;
  return (
    <li><button type="button" aria-current={active} onClick={() => onPick(entry.printing.id)}>
      <span className="variant-art"><CardImage src={imageUrl(index.catalog, entry.printing, 'small')} name={entry.card.name} code={entry.card.code} />{n > 0 && <em>{n}</em>}</span>
      <span>{entry.printing.label || VARIANT[entry.printing.kind]}</span><small>{entry.set.code}</small><small>{money?.text ?? 'Sem preço'}</small>
    </button></li>
  );
}

function Lots({ entry }: { entry: Entry }) {
  const { owned } = useApp();
  const places = usePlaces();
  const lots = owned.get(entry.printing.id)?.lots ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const [selling, setSelling] = useState(false);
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
            {total > 0 && <button type="button" className="btn" onClick={() => setSelling(true)}><Icon name="tag" />Vender</button>}
          </div>}
      {selling && <SaleForm from={{ kind: 'card', lots }} onClose={() => setSelling(false)} />}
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

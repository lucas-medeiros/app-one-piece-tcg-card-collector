import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { summarizeSales } from '../domain/sales';
import { movers, pastValue, summarize, topHoldings, type Mover, type Point } from '../domain/value';
import { repo, useApp, useHistoryFile } from '../data/store';
import { Arrow, Empty, Segmented } from '../ui/bits';
import { CardRow } from '../ui/CardRow';
import { Icon } from '../ui/Icon';
import { date, plural } from '../ui/labels';
import { LineChart } from '../ui/LineChart';
import { useMoney } from '../ui/useMoney';

const SPANS = [['30', '30 dias'], ['90', '90 dias'], ['365', '1 ano']] as const;
const PERIODS = [['7', '7 dias'], ['30', '30 dias'], ['90', '90 dias']] as const;

export function ValuePage() {
  const { items, sealed, sales, pricing, stored, settings } = useApp();
  const m = useMoney();
  const history = useHistoryFile();
  const s = useMemo(() => summarize(pricing, items, sealed), [pricing, items, sealed]);
  const sold = useMemo(() => summarizeSales(sales, pricing), [sales, pricing]);
  const top = useMemo(() => topHoldings(pricing, items, 10), [pricing, items]);

  if (!items.length && !sealed.length) return (
    <main className="page"><header className="top"><h1>Valor</h1></header>
      <Empty title="Nada para somar ainda"><p>Adicione cartas à coleção para ver quanto ela vale e como os preços mudam.</p><div className="actions"><Link className="btn primary" to="/lote">Digitar códigos</Link><Link className="btn" to="/">Escolher um set</Link>{sales.length > 0 && <Link className="btn" to="/vendas">Ver vendas</Link>}</div></Empty></main>
  );
  const partial = s.copiesWithCost < s.copies;
  return (
    <main className="page narrow">
      <header className="top"><h1>Valor</h1></header>
      <section className="worth">
        <p className="worth-total">{m.format(s.value)}</p>
        <dl className="worth-parts">
          <div><dt>Custo</dt><dd>{s.copiesWithCost ? m.format(s.cost) : 'Não informado'}</dd></div>
          {s.copiesInGain > 0 && <div><dt>{s.gain < 0 ? 'Prejuízo' : 'Lucro'}{sales.length > 0 && ' na coleção'}</dt><dd><Arrow v={s.gain} />{m.signed(s.gain)}{s.gainBase > 0 && ` (${m.pct((s.gain / s.gainBase) * 100)})`}</dd></div>}
          {sold.copiesInGain > 0 && <div><dt>{sold.gain < 0 ? 'Prejuízo' : 'Lucro'} em vendas</dt><dd><Arrow v={sold.gain} />{m.signed(sold.gain)}</dd></div>}
        </dl>
        {partial && <p className="hint">{s.copiesWithCost ? `Só ${s.copiesWithCost.toLocaleString('pt-BR')} de ${plural(s.copies, 'item', 'itens')} com preço pago. Os outros ficam fora do custo e do resultado.` : 'Informe o preço pago na ficha da carta para ver lucro ou prejuízo.'}</p>}
        {s.unpriced > 0 && <p className="hint">{plural(s.unpriced, 'item está', 'itens estão')} sem preço e fora do total.</p>}
        {s.gradedAtRaw > 0 && <p className="hint">{plural(s.gradedAtRaw, 'graduada conta', 'graduadas contam')} pelo preço da carta sem graduação. Informe o valor atual no lote para corrigir.</p>}
        <p className="hint">{stored.prices.source}, {date(stored.prices.updatedAt)}. {pricing.currency === 'BRL' ? `Dólar a R$ ${pricing.rate!.toLocaleString('pt-BR', { maximumFractionDigits: 4 })}, ${m.fixedRate ? 'informado por você' : `${m.fx!.source}, ${date(m.fx!.date)}`}.` : settings.currency === 'BRL' && <>Sem câmbio, os valores estão em dólar. <Link to="/ajustes">Informar câmbio</Link></>}</p>
        <Link className="btn" to="/vendas"><Icon name="tag" />Vendas{sales.length > 0 && ` (${sales.length})`}</Link>
      </section>
      <Evolution />
      {history && <Movers />}
      <section className="block"><h2>Mais valiosas</h2>
        <ul>{top.map((h) => <li key={`${h.id}${h.finish}${h.unit}`}><CardRow id={h.id} snapshot={items.find((i) => i.printingId === h.id)?.snapshot} value={m.format(h.unit)} sub={h.quantity > 1 ? `${h.quantity}x, ${m.format(h.total)}` : null} /></li>)}</ul>
      </section>
    </main>
  );
}

function Evolution() {
  const { items, sealed, pricing } = useApp();
  const m = useMoney();
  const history = useHistoryFile();
  const days = useLiveQuery(repo.days, []);
  const [span, setSpan] = useState<(typeof SPANS)[number][0]>('90');
  const [picked, setPicked] = useState<'past' | 'days' | null>(null);

  const recorded = useMemo<Point[]>(() => (days ?? []).flatMap((d) => { const value = pricing.currency === 'BRL' ? d.brl : d.usd; return value === null ? [] : [{ date: d.date, value }]; }), [days, pricing.currency]);
  const past = useMemo(() => (history ? pastValue(pricing, items, sealed, history, m.fixedRate) : []), [history, pricing, items, sealed, m.fixedRate]);
  // Até juntar uma semana de registros, o gráfico que já tem o que mostrar abre primeiro.
  const view = picked ?? (recorded.length >= 7 || !past.length ? 'days' : 'past');
  const all = view === 'past' ? past : recorded;
  const from = all.length ? new Date(Date.parse(all.at(-1)!.date) - Number(span) * 86_400_000).toISOString().slice(0, 10) : '';
  const points = all.filter((p) => p.date >= from);
  const change = points.length > 1 ? points.at(-1)!.value - points[0]!.value : null;

  return (
    <section className="block"><h2>Evolução</h2>
      <div className="toolbar">
        <Segmented label="O que mostrar" value={view} options={[['past', 'Cartas de hoje'], ['days', 'Registro diário']]} onChange={setPicked} />
        <Segmented label="Período do gráfico" value={span} options={SPANS} onChange={setSpan} />
      </div>
      {points.length > 1 ? <>
        <p className="change"><Arrow v={change!} /><b>{m.signed(change!)}</b>{points[0]!.value > 0 && ` (${m.pct((change! / points[0]!.value) * 100)})`} desde {date(points[0]!.date)}</p>
        <LineChart points={points} label={view === 'past' ? 'Valor da coleção de hoje a preços passados' : 'Valor registrado da coleção'} format={m.format} axis={m.axis}
          note={view === 'past' ? 'Quanto os itens que você tem hoje valeriam em cada data. Só os preços e o câmbio mudam.' : 'O total que o app registrou em cada dia de uso. Também muda quando você adiciona ou tira itens.'} />
      </> : <p className="hint">{view === 'days' ? 'O app guarda o valor da coleção a cada dia de uso. O gráfico aparece a partir do segundo dia registrado.' : 'O histórico de preços ainda não foi baixado. Ele chega na próxima verificação do catálogo, com internet.'}</p>}
    </section>
  );
}

function Movers() {
  const { items, pricing } = useApp();
  const history = useHistoryFile()!;
  const m = useMoney();
  const [period, setPeriod] = useState<(typeof PERIODS)[number][0]>('30');
  const r = useMemo(() => (history ? movers(pricing, items, history, Number(period)) : null), [history, pricing, items, period]);
  if (!r) return null;
  const list = (title: string, rows: Mover[]) => rows.length > 0 && (
    <div><h3>{title}</h3><ul>{rows.slice(0, 5).map((x) => (
      <li key={`${x.id}${x.finish}`}><CardRow id={x.id} value={<><Arrow v={x.change} />{m.signed(x.change)}</>} sub={m.pct(x.pct)} detail={`${x.quantity > 1 ? `${x.quantity}x, ` : ''}de ${m.format(x.before)} para ${m.format(x.now)}`} /></li>
    ))}</ul></div>
  );
  return (
    <section className="block"><h2>Altas e baixas</h2>
      <Segmented label="Período das variações" value={period} options={PERIODS} onChange={setPeriod} />
      {r.since === null ? <p className="hint">Sem preços antigos para comparar neste período.</p> : !r.up.length && !r.down.length ? <p className="hint">Nenhum preço mudou desde {date(r.since)}.</p>
        : <><p className="hint">Preço de mercado por cópia, desde {date(r.since)}. A ordem considera quantas cópias você tem.</p>{list('Altas', r.up)}{list('Baixas', r.down)}</>}
    </section>
  );
}

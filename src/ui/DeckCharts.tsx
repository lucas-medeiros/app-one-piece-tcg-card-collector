import type { DeckStats } from '../domain/deck';
import { LAST_COST } from '../domain/deck';
import { plural } from './labels';

const cards = (n: number) => plural(n, 'carta', 'cartas');

/** Uma série só, com o número em cima de cada coluna: o gráfico dispensa eixo, legenda e dica. */
export function CostCurve({ curve }: { curve: number[] }) {
  const top = Math.max(...curve, 1);
  return (
    <ol className="curve">{curve.map((n, cost) => (
      <li key={cost} aria-label={`Custo ${cost}${cost === LAST_COST ? ' ou mais' : ''}: ${cards(n)}`}>
        <div>{n > 0 && <b>{n}</b>}<i style={{ height: `${(n / top) * 120}px` }} /></div><span>{cost}{cost === LAST_COST && '+'}</span>
      </li>
    ))}</ol>
  );
}

export function Bars({ rows }: { rows: [label: string, n: number][] }) {
  const top = Math.max(...rows.map(([, n]) => n), 1);
  return <dl className="bars">{rows.map(([label, n]) => <div key={label}><dt>{label}</dt><dd><i style={{ width: `${(n / top) * 100}%` }} /><b>{n}</b></dd></div>)}</dl>;
}

export function DeckNumbers({ stats: s }: { stats: DeckStats }) {
  return (
    <>
      <section className="block"><h2>Curva de custo</h2><CostCurve curve={s.curve} />
        {s.averageCost !== null && <p className="hint">Custo médio {s.averageCost.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}.</p>}</section>
      <section className="block"><h2>Counter</h2><Bars rows={[['+2000', s.counters.k2], ['+1000', s.counters.k1], ['Character sem counter', s.counters.none], ['Event com [Counter]', s.counters.events]]} /></section>
      <section className="block"><h2>Tipos</h2><Bars rows={[['Characters', s.types.Character], ['Events', s.types.Event], ['Stages', s.types.Stage]]} />
        <p className="hint">{cards(s.triggers)} com [Trigger].</p></section>
    </>
  );
}

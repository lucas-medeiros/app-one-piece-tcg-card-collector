import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Point } from '../domain/value';

const H = 200, TOP = 14, BOTTOM = 26, RIGHT = 12;
const time = (d: string) => Date.parse(`${d}T12:00:00Z`);
const day = (d: string, withYear = true) => new Date(time(d)).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', ...(withYear && { year: 'numeric' }), timeZone: 'UTC' }).replaceAll(' de ', ' ').replace('.', '');

function ticks(min: number, max: number): number[] {
  const raw = (max - min) / 3, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const first = Math.floor(min / step);
  return Array.from({ length: Math.ceil(max / step) - first + 1 }, (_, i) => (first + i) * step);
}

/** Uma série no tempo. A escala vertical não parte do zero: o interesse é a variação, e os valores ficam no eixo. */
export function LineChart({ points, label, format, axis, note }: { points: Point[]; label: string; format: (v: number) => string; axis: (ticks: number[]) => string[]; note?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number | null>(null);
  const tipId = useId();
  useLayoutEffect(() => {
    const el = box.current!;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  const g = useMemo(() => {
    const values = points.map((p) => p.value);
    let min = Math.min(...values), max = Math.max(...values);
    const pad = (max - min) * 0.08 || Math.max(max * 0.1, 0.05);
    min = Math.max(0, min - pad); max += pad;
    const ys = ticks(min, max), lo = ys[0]!, hi = ys.at(-1)!;
    const labels = axis(ys);
    const left = Math.max(...labels.map((l) => l.length)) * 6.6 + 10;
    const t0 = time(points[0]!.date), t1 = time(points.at(-1)!.date);
    const x = (d: string) => (t1 === t0 ? (left + width - RIGHT) / 2 : left + ((time(d) - t0) / (t1 - t0)) * (width - left - RIGHT));
    const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOTTOM);
    const xy = points.map((p) => [x(p.date), y(p.value)] as const);
    return { ys, labels, left, y, xy, path: xy.map(([a, b], i) => `${i ? 'L' : 'M'}${a.toFixed(1)},${b.toFixed(1)}`).join('') };
  }, [points, width, axis]);

  const last = points.length - 1;
  const seek = (e: PointerEvent) => {
    const px = e.clientX - box.current!.getBoundingClientRect().left;
    setAt(g.xy.reduce((best, [x], i) => (Math.abs(x - px) < Math.abs(g.xy[best]![0] - px) ? i : best), 0));
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: (at ?? last + 1) - 1, ArrowRight: (at ?? last - 1) + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setAt(Math.min(last, Math.max(0, to)));
  };
  const crossYear = points[0]!.date.slice(0, 4) !== points[last]!.date.slice(0, 4);
  const base = H - BOTTOM;
  const dot = g.xy[at ?? last]!;
  return (
    <figure className="chart">
      <div ref={box} className="chart-plot" tabIndex={0} role="group" aria-label={`${label}. Use as setas para percorrer as datas.`} aria-describedby={tipId}
        onPointerMove={seek} onPointerDown={seek} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}>
        {width > 0 && <svg width={width} height={H} aria-hidden="true">
          {g.ys.map((v, i) => <g key={v}><line className="chart-grid" x1={g.left} x2={width - RIGHT} y1={g.y(v)} y2={g.y(v)} /><text x={g.left - 7} y={g.y(v) + 4} textAnchor="end">{g.labels[i]}</text></g>)}
          <text x={g.left} y={H - 6}>{day(points[0]!.date, crossYear)}</text>
          {last > 0 && <text x={width - RIGHT} y={H - 6} textAnchor="end">{day(points[last]!.date, crossYear)}</text>}
          {last > 0 && <path className="chart-area" d={`${g.path}L${g.xy[last]![0]},${base}L${g.xy[0]![0]},${base}Z`} />}
          {at !== null && <line className="chart-cross" x1={dot[0]} x2={dot[0]} y1={TOP} y2={base} />}
          <path className="chart-line" d={g.path} />
          <circle className="chart-dot" cx={dot[0]} cy={dot[1]} r={5} />
        </svg>}
        <output id={tipId} className="chart-tip" style={{ left: dot[0], transform: `translateX(-${width ? (dot[0] / width) * 100 : 0}%)` }}>
          <b>{format(points[at ?? last]!.value)}</b>{day(points[at ?? last]!.date)}
        </output>
      </div>
      {note && <figcaption className="hint">{note}</figcaption>}
      <details className="more chart-table"><summary>Ver em tabela</summary>
        <table><thead><tr><th>Data</th><th>Valor</th></tr></thead><tbody>{points.toReversed().map((p) => <tr key={p.date}><td>{day(p.date)}</td><td>{format(p.value)}</td></tr>)}</tbody></table>
      </details>
    </figure>
  );
}

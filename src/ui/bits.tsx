import { useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react';
import type { Progress } from '../domain/progress';

/** Régua graduada, como a borda de uma carta náutica: cada segmento vale 10%. */
export function Ruler({ have, total, label }: { have: number; total: number; label: string }) {
  const pct = total ? (have / total) * 100 : 0;
  return (
    <div className="ruler" data-done={total > 0 && have === total} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={total} aria-valuenow={have}>
      <i style={{ width: `${have > 0 ? Math.max(pct, 1.5) : 0}%` }} />
    </div>
  );
}

export const Count = ({ p }: { p: Pick<Progress, 'have' | 'total'> }) => <span className="count"><b>{p.have}</b>/{p.total}</span>;

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="segmented" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><strong>{title}</strong>{children}</div>;
}

/** Aviso curto no rodapé. Um por vez. */
let current: { id: number; text: string } | null = null;
let timer: ReturnType<typeof setTimeout>;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
export function toast(text: string) {
  current = { id: Date.now(), text };
  clearTimeout(timer);
  timer = setTimeout(() => { current = null; emit(); }, 3500);
  emit();
}
export function Toaster() {
  const t = useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => current);
  const ref = useRef<HTMLDivElement>(null);
  // popover entra na camada do topo depois do <dialog>; sem isso o aviso ficaria atrás do painel aberto.
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(':popover-open')) el.hidePopover();
    if (t) el.showPopover();
  }, [t]);
  return <div ref={ref} popover="manual" className="toast" role="status" aria-live="polite">{t && <span key={t.id}>{t.text}</span>}</div>;
}

/** Seta de alta ou baixa; nada quando a variação é zero. */
export const Arrow = ({ v }: { v: number }) => (Math.abs(v) < 0.005 ? null : <span className="arrow" data-up={v > 0} aria-hidden="true">{v > 0 ? '▲' : '▼'}</span>);

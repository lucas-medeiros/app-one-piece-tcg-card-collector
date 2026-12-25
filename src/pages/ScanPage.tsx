import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { parseLine } from '../domain/bulk';
import { defaultPrinting, imageUrl, type Entry } from '../domain/catalogIndex';
import { addRead, choose, parseQueue, settle, step, undoRead, waiting, type ScanRow } from '../domain/scanQueue';
import { repo, useApp } from '../data/store';
import { guideIn, photoGuesses, toVideo } from '../scan/framing';
import { Votes } from '../scan/readCode';
import { openReader, type CodeReader } from '../scan/reader';
import { useCamera, type CameraState } from '../scan/useCamera';
import { Empty, Segmented, toast } from '../ui/bits';
import { CardImage } from '../ui/CardGrid';
import { usePlaces } from '../ui/CardSheet';
import { Icon } from '../ui/Icon';
import { plural, VARIANT } from '../ui/labels';
import { useLotForm } from '../ui/LotForm';
import { useOpeningTarget, type OpeningTarget } from '../ui/useOpening';

const ZOOM = 'zoom-scanner';
const ZOOMS = [['1', '1x'], ['1.5', '1,5x'], ['2', '2x'], ['3', '3x']] as const;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Mais comum primeiro, na ordem em que a pessoa costuma encontrar. */
const byLikely = (options: Entry[], likely: (o: Entry[]) => Entry[]) => {
  const first = defaultPrinting(likely(options));
  return first ? [first, ...options.filter((o) => o !== first)] : [];
};

export function ScanPage() {
  const target = useOpeningTarget();
  // Uma fila por destino: leituras soltas não podem cair dentro de uma abertura, nem o contrário.
  return <ScanQueue key={target?.id ?? ''} target={target} />;
}

function ScanQueue({ target }: { target: OpeningTarget | null }) {
  const { index } = useApp();
  const QUEUE = target?.queue ?? 'leituras';
  const [reviewing, setReviewing] = useState(false);
  const printings = useCallback((code: string) => index.byCode.get(code)?.map((e) => e.printing.id) ?? [], [index]);
  const [rows, setRows] = useState<ScanRow[]>(() => parseQueue(localStorage.getItem(QUEUE), printings));
  useEffect(() => { if (rows.length) localStorage.setItem(QUEUE, JSON.stringify(rows)); else localStorage.removeItem(QUEUE); }, [rows, QUEUE]);
  const add = useCallback((code: string, quantity = 1) => setRows((r) => addRead(r, code, quantity, printings(code))), [printings]);

  return (
    <main className="page narrow">
      <header className="top">
        <div className="crumbs">{reviewing
          ? <button type="button" className="icon-btn" aria-label="Voltar ao scanner" onClick={() => setReviewing(false)}><Icon name="back" /></button>
          : <Link to={target?.path ?? '/colecao'} className="icon-btn" aria-label={target ? 'Voltar à abertura' : 'Voltar à coleção'}><Icon name="back" /></Link>}
          <h1>{reviewing ? 'Conferir leituras' : 'Scanner'}</h1></div>
        {target && <p className="hint">Para a abertura de {target.name}</p>}
      </header>
      {reviewing ? <Review rows={rows} setRows={setRows} target={target} onBack={() => setReviewing(false)} /> : <Scanner rows={rows} add={add} setRows={setRows} onReview={() => setReviewing(true)} />}
    </main>
  );
}

type SetRows = (change: (rows: ScanRow[]) => ScanRow[]) => void;

const TROUBLE: Record<Exclude<CameraState, 'on' | 'starting'>, [string, string]> = {
  denied: ['Sem permissão para a câmera', 'Libere a câmera para este site nos ajustes do navegador ou do aparelho e tente de novo.'],
  missing: ['Câmera não encontrada', 'Este aparelho ou navegador não ofereceu uma câmera.'],
  failed: ['A câmera não abriu', 'Outro app pode estar usando a câmera. Feche-o e tente de novo.'],
};

function Scanner({ rows, add, setRows, onReview }: { rows: ScanRow[]; add: (code: string, quantity?: number) => void; setRows: SetRows; onReview: () => void }) {
  const { index } = useApp();
  const [zoom, setZoom] = useState(() => ZOOMS.find(([z]) => z === localStorage.getItem(ZOOM))?.[0] ?? null);
  const camera = useCamera(zoom && Number(zoom));
  const { video, state, digitalZoom } = camera;
  const view = useRef<HTMLDivElement>(null);
  const [reader, setReader] = useState<CodeReader | null>(null);
  const [readerError, setReaderError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [last, setLast] = useState<{ code: string; at: number } | null>(null);
  const [slow, setSlow] = useState(false);
  const [photo, setPhoto] = useState<'reading' | 'failed' | null>(null);
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string | null>(null);
  const votes = useRef(new Votes());

  useEffect(() => {
    let alive = true, opened: CodeReader | null = null;
    setReaderError(false);
    openReader((code) => index.byCode.has(code)).then((r) => { if (alive) { opened = r; setReader(r); } else r.close(); }, () => { if (alive) setReaderError(true); });
    return () => { alive = false; opened?.close(); setReader(null); };
  }, [index, attempt]);

  const accept = useCallback((code: string, quantity = 1) => {
    add(code, quantity);
    setLast({ code, at: Date.now() });
    setSlow(false);
    navigator.vibrate?.(60);
  }, [add]);

  useEffect(() => {
    if (!reader || state !== 'on' || photo === 'reading') return;
    let alive = true, quiet = Date.now();
    const run = async () => {
      while (alive) {
        const v = video.current, box = view.current?.getBoundingClientRect();
        if (v && box && v.videoWidth) {
          const codes = await reader.read(v, toVideo(guideIn(box), box, { width: v.videoWidth, height: v.videoHeight }, digitalZoom)).catch(() => []);
          if (!alive) return;
          const code = votes.current.push(codes);
          if (code) accept(code);
          if (codes.length) { quiet = Date.now(); setSlow(false); } else if (Date.now() - quiet > 7000) setSlow(true);
        }
        await wait(60);
      }
    };
    void run();
    return () => { alive = false; };
  }, [reader, state, photo, digitalZoom, accept, video]);

  const readPhoto = async (file: File | undefined) => {
    if (!file || !reader) return;
    setPhoto('reading');
    try {
      const image = await createImageBitmap(file);
      let found: string | undefined;
      for (const guess of photoGuesses(image)) if ((found = (await reader.read(image, guess))[0])) break;
      image.close();
      if (found) accept(found);
      setPhoto(found ? null : 'failed');
    } catch { setPhoto('failed'); }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { code, quantity, error } = parseLine(typed);
    if (error || !code || !index.byCode.has(code)) return setTypedError(error ?? 'Código não existe no catálogo');
    setTypedError(null);
    setTyped('');
    accept(code, quantity);
  };

  const total = rows.reduce((n, r) => n + r.read, 0), pending = rows.reduce((n, r) => n + waiting(r), 0);
  const options = last ? index.byCode.get(last.code) ?? [] : [], shown = defaultPrinting(options), lastRow = last && rows.find((r) => r.code === last.code);
  const status = readerError ? 'O leitor não abriu.' : !reader ? 'Preparando o leitor…' : slow ? 'Embaçado? Afaste e aumente o zoom. Evite reflexo.' : 'Encaixe os cantos de baixo da carta na moldura';

  return <>
    <div className="scan-view" ref={view} data-off={state !== 'on'}>
      <video ref={video} playsInline muted autoPlay aria-label="Imagem da câmera" style={{ transform: `scale(${digitalZoom})` }} />
      {state === 'on' ? <><div className="scan-guide" aria-hidden="true"><i /></div>{last && <div key={last.at} className="scan-flash" aria-hidden="true" />}<p className="scan-status" role="status">{status}</p></>
        : state === 'starting' ? <p className="scan-status" role="status">Abrindo a câmera…</p>
        : <div className="scan-trouble" role="alert"><strong>{TROUBLE[state][0]}</strong><p>{TROUBLE[state][1]} Você também pode tirar uma foto ou digitar o código.</p><button type="button" className="btn" onClick={camera.retry}>Tentar de novo</button></div>}
    </div>
    <section className="scan-last" aria-live="polite">{last && shown && lastRow
      ? <><span className="bulk-art"><CardImage src={imageUrl(index.catalog, shown.printing, 'small')} name="" code={last.code} /></span>
          <div><b>{lastRow.read}x {last.code}</b> {shown.card.name}<small>{options.length > 1 ? `${options.length} variantes para escolher na conferência` : 'Variante única'}</small></div>
          <div className="stepper"><button type="button" aria-label={`Tirar uma ${last.code}`} onClick={() => setRows((r) => undoRead(r, last.code))}><Icon name="minus" /></button><output aria-label={`${lastRow.read} lidas`}>{lastRow.read}</output><button type="button" aria-label={`Mais uma ${last.code}`} onClick={() => add(last.code)}><Icon name="plus" /></button></div></>
      : <p className="hint">As cartas lidas aparecem aqui. Para outra cópia da mesma carta, toque em + ou tire a carta da moldura e volte com a próxima.</p>}</section>
    <div className="actions"><button type="button" className="btn primary" disabled={!total} onClick={onReview}>Conferir {plural(total, 'carta', 'cartas')}</button>
      {pending > 0 && <span className="hint">{plural(pending, 'espera', 'esperam')} a escolha da variante</span>}</div>
    {readerError && <div className="notice" role="alert"><p>O leitor é baixado na primeira vez que o scanner abre e precisa de internet. Sem ele, ainda dá para digitar os códigos.</p><button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>Tentar de novo</button></div>}
    <div className="toolbar scan-tools">
      <Segmented label="Zoom" value={String(camera.zoom) as (typeof ZOOMS)[number][0]} options={ZOOMS} onChange={(z) => { setZoom(z); localStorage.setItem(ZOOM, z); }} />
      <div className="actions">
        {camera.toggleTorch && <button type="button" className="btn" aria-pressed={camera.torch} onClick={camera.toggleTorch}><Icon name="light" />Luz</button>}
        <label className="btn" aria-disabled={!reader || photo === 'reading'}><Icon name="camera" />{photo === 'reading' ? 'Lendo…' : 'Foto'}<input className="sr" type="file" accept="image/*" disabled={!reader || photo === 'reading'} onChange={(e) => { void readPhoto(e.target.files?.[0]); e.target.value = ''; }} /></label>
      </div>
    </div>
    {photo === 'failed' && <p className="error" role="alert">Não encontrei o código na foto. Deixe a carta reta e centralizada, ou digite o código.</p>}
    <form className="search scan-type" onSubmit={submit}><label><input aria-label="Digitar código" placeholder="Ou digite: OP01-001 x3" value={typed} autoCapitalize="characters" autoCorrect="off" spellCheck={false} enterKeyHint="done" onChange={(e) => { setTyped(e.target.value); setTypedError(null); }} /></label>
      <button type="submit" className="btn" disabled={!typed.trim()}>Incluir</button></form>
    {typedError && <p className="error" role="alert">{typedError}</p>}
  </>;
}

function Review({ rows, setRows, target, onBack }: { rows: ScanRow[]; setRows: SetRows; target: OpeningTarget | null; onBack: () => void }) {
  const { index } = useApp();
  const navigate = useNavigate();
  const places = usePlaces();
  const form = useLotForm(undefined, true);
  const [saving, setSaving] = useState(false);
  const { ready, rest } = useMemo(() => settle(rows), [rows]);
  // A ordem fica parada durante a conferência; reordenar a cada toque faria a pessoa perder o lugar.
  const [order] = useState(() => rows.toSorted((a, b) => Number(waiting(b) > 0) - Number(waiting(a) > 0)).map((r) => r.code));
  const total = ready.reduce((n, r) => n + r.quantity, 0), pending = rest.reduce((n, r) => n + r.read, 0);
  const change = (code: string, f: (r: ScanRow) => ScanRow) => setRows((all) => all.map((r) => (r.code === code ? f(r) : r)));

  const save = async () => {
    const details = form.read();
    if (!details || saving) return;
    setSaving(true);
    try {
      const { quantity: _, ...common } = details;
      const found = ready.flatMap(({ id, quantity }) => { const entry = index.byId.get(id); return entry ? [{ entry, quantity }] : []; });
      if (target) await target.add(found); else await repo.addMany(found, common);
      setRows(() => rest);
      toast(plural(total, 'carta adicionada', 'cartas adicionadas'));
      if (!rest.length) void navigate(target?.path ?? '/colecao');
    } finally { setSaving(false); }
  };

  if (!rows.length) return <Empty title="Nenhuma carta para conferir"><button type="button" className="btn primary" onClick={onBack}>Voltar ao scanner</button></Empty>;
  return <>
    <p className="hint">Toque na imagem igual à sua carta. Se o código foi lido errado, exclua a linha.</p>
    <ul className="scan-rows">{order.flatMap((code) => {
      const r = rows.find((x) => x.code === code);
      if (!r) return [];
      const options = byLikely(index.byCode.get(code) ?? [], target?.likely ?? ((o) => o)), free = waiting(r);
      return [<li key={code}>
        <div className="scan-row-head"><h2>{code} <span>{options[0]?.card.name}</span></h2><button type="button" className="icon-btn" aria-label={`Excluir ${code}`} onClick={() => setRows((all) => all.filter((x) => x.code !== code))}><Icon name="close" /></button></div>
        <p className={free ? 'lack' : 'hint'}>{free ? `Escolha a variante${r.read > 1 ? ` de ${plural(free, 'cópia', 'cópias')}` : ''}` : plural(r.read, 'cópia', 'cópias')}</p>
        <div className="variants scan-variants">{options.map((o) => {
          const n = r.picks[o.printing.id] ?? 0, label = o.printing.label || VARIANT[o.printing.kind];
          return <div key={o.printing.id}>
            <button type="button" aria-pressed={n > 0} aria-label={`${code}, ${label}, ${o.set.code}`} onClick={() => change(code, (x) => choose(x, o.printing.id))}>
              <span className="variant-art"><CardImage src={imageUrl(index.catalog, o.printing, 'medium')} name={o.card.name} code={code} /></span>{label}<small>{o.set.code}</small></button>
            {n > 0 && <div className="stepper"><button type="button" aria-label={`Tirar uma ${label}`} onClick={() => change(code, (x) => step(x, o.printing.id, -1))}><Icon name="minus" /></button><output aria-label={`${n} de ${label}`}>{n}</output><button type="button" aria-label={`Mais uma ${label}`} onClick={() => change(code, (x) => step(x, o.printing.id, 1))}><Icon name="plus" /></button></div>}
          </div>;
        })}</div>
      </li>];
    })}</ul>
    {!target && <details className="more"><summary>Detalhes para todas (condição, preço, local…)</summary>{form.fields(['normal', 'foil'], places)}</details>}
    <div className="actions sticky-actions"><button type="button" className="btn primary" disabled={!total || saving} onClick={() => void save()}>Adicionar {plural(total, 'carta', 'cartas')}</button>
      {pending > 0 && <span className="hint">{plural(pending, 'carta fica', 'cartas ficam')} aqui até você escolher a variante.</span>}</div>
  </>;
}

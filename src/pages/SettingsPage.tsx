import { useEffect, useRef, useState } from 'react';
import { createBackup, parseBackup, type ParsedBackup } from '../domain/backup';
import { fromCsv, toCsv, type CsvImport } from '../domain/csv';
import { parseDecimal } from '../domain/money';
import { repo, useApp } from '../data/store';
import { Segmented, toast } from '../ui/bits';
import { CloudPanel } from '../ui/CloudPanel';
import { date, dateTime, plural } from '../ui/labels';
import { saveFile } from '../ui/share';
import { Sheet } from '../ui/Sheet';

type Pending = { kind: 'csv'; result: CsvImport } | ({ kind: 'json' } & ParsedBackup);

export function SettingsPage() {
  const { settings, stored, items, sealed, wishlist, binders, decks, matches, index, sync, cloud } = useApp();
  const [rate, setRate] = useState(settings.usdBrl ? String(settings.usdBrl).replace('.', ',') : '');
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void navigator.storage?.persisted?.().then(setPersisted); }, []);

  const stamp = new Date().toISOString().slice(0, 10);
  const { manifest } = stored;
  const hasData = [items, sealed, wishlist, binders, decks, matches].some((l) => l.length > 0);
  const badRate = rate.trim() !== '' && !parseDecimal(rate);

  const exportJson = async () => {
    const now = new Date().toISOString();
    if (await saveFile(`conves-backup-${stamp}.json`, 'application/json', JSON.stringify(createBackup(await repo.exportAll(), { ...settings, lastBackupAt: now }, now), null, 1))) {
      await repo.saveSettings({ lastBackupAt: now });
      toast('Backup gerado');
    }
  };
  const read = async (f: File) => {
    setError(null);
    try {
      const text = await f.text();
      if (f.name.toLowerCase().endsWith('.json') || text.trimStart().startsWith('{')) setPending({ kind: 'json', ...parseBackup(text) });
      else setPending({ kind: 'csv', result: fromCsv(text, index) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Não foi possível ler o arquivo.'); }
  };

  return (
    <main className="page narrow">
      <header className="top"><h1>Ajustes</h1></header>

      <section className="panel"><h2>Seus dados</h2>
        <p>{cloud.link ? 'A coleção fica neste aparelho e no seu repositório do GitHub. O backup é uma cópia a mais, que não depende de nenhum dos dois.' : 'A coleção fica só neste aparelho. Limpar os dados do navegador apaga tudo, então guarde um backup de vez em quando.'}</p>
        <p className="hint">{settings.lastBackupAt ? `Último backup: ${dateTime(settings.lastBackupAt)}.` : 'Nenhum backup feito ainda.'} {persisted === false && 'O navegador pode apagar os dados se faltar espaço; instalar o app reduz esse risco.'}</p>
        <div className="actions">
          <button type="button" className="btn primary" disabled={!hasData} onClick={() => void exportJson()}>Fazer backup (JSON)</button>
          <button type="button" className="btn" disabled={!items.length} onClick={() => void saveFile(`conves-colecao-${stamp}.csv`, 'text/csv', toCsv(items))}>Exportar CSV</button>
          <button type="button" className="btn" onClick={() => file.current?.click()}>Importar arquivo</button>
          <input ref={file} hidden type="file" accept=".csv,.json,text/csv,application/json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void read(f); }} />
        </div>
        <p className="hint">O backup leva tudo: cartas, selados, desejos, pastas, decks, partidas, preços informados e registro diário. O CSV leva só as cartas.</p>
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      <CloudPanel />

      <section className="panel"><h2>Preferências</h2>
        <div className="setting"><span>Tema</span><Segmented label="Tema" value={settings.theme} options={[['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Escuro']]} onChange={(theme) => void repo.saveSettings({ theme })} /></div>
        <div className="setting"><span>Moeda dos preços</span><Segmented label="Moeda" value={settings.currency} options={[['BRL', 'Real'], ['USD', 'Dólar']]} onChange={(currency) => void repo.saveSettings({ currency })} /></div>
        <label className="setting"><span>Câmbio: 1 dólar em reais<small>{manifest.fx ? `Em branco, usa ${manifest.fx.usdBrl.toLocaleString('pt-BR', { maximumFractionDigits: 4 })} (${manifest.fx.source}, ${date(manifest.fx.date)}).` : 'Sem câmbio automático no momento. Em branco, os preços aparecem em dólar.'}</small></span>
          <input inputMode="decimal" placeholder={manifest.fx ? 'Automático' : '0,00'} value={rate} aria-invalid={badRate} onChange={(e) => { setRate(e.target.value); const n = parseDecimal(e.target.value); if (n || !e.target.value.trim()) void repo.saveSettings({ usdBrl: n }); }} /></label>
        <label className="setting"><span>Cópias para guardar<small>O que passar disso entra na lista de troca. Use 4 se você monta decks.</small></span>
          <select value={settings.keepCopies} onChange={(e) => void repo.saveSettings({ keepCopies: Number(e.target.value) })}>{[0, 1, 2, 3, 4].map((n) => <option key={n}>{n}</option>)}</select></label>
      </section>

      <section className="panel"><h2>Catálogo</h2>
        {manifest.source.sample && <p className="error">Este é um catálogo de exemplo, com cartas fictícias.</p>}
        <p>{plural(manifest.counts.printings, 'impressão', 'impressões')} em {plural(manifest.counts.sets, 'set', 'sets')}. {manifest.source.url ? <a href={manifest.source.url} target="_blank" rel="noreferrer">{manifest.source.name}</a> : manifest.source.name}, dados de {date(manifest.sourceUpdatedAt)}.</p>
        <p className="hint">Verificado neste aparelho em {dateTime(stored.checkedAt)}.{sync.error && <span className="error"> A última verificação falhou: {sync.error} O catálogo guardado continua valendo.</span>}</p>
        <button type="button" className="btn" disabled={sync.busy} onClick={() => void sync.run()}>{sync.busy ? 'Verificando…' : 'Verificar atualização'}</button>
      </section>

      <section className="panel fine"><h2>Sobre</h2>
        <p>Projeto pessoal e não oficial, sem afiliação, patrocínio ou aprovação de Bandai, Shueisha ou Toei Animation. Nomes, textos e imagens das cartas pertencem aos seus donos.</p>
        <p>Catálogo e preços do TCGplayer, obtidos por <a href="https://tcgcsv.com" target="_blank" rel="noreferrer">TCGCSV</a>. Câmbio PTAX dos dados abertos do Banco Central. Obrigado!</p>
      </section>

      {pending && <ImportSheet pending={pending} onClose={() => setPending(null)} />}
    </main>
  );
}

function ImportSheet({ pending, onClose }: { pending: Pending; onClose: () => void }) {
  const { items: current, cloud } = useApp();
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const data = pending.kind === 'json' ? pending.data : { items: pending.result.items };
  const { items } = data;
  const extras = pending.kind === 'json' ? [[pending.data.sealed, 'selado', 'selados'], [pending.data.wishlist, 'desejo', 'desejos'], [pending.data.binders, 'pasta', 'pastas'], [pending.data.decks, 'deck', 'decks'], [pending.data.matches, 'partida', 'partidas']] as const : [];
  const listed = extras.flatMap(([l, one, many]) => (l?.length ? [plural(l.length, one, many)] : []));
  const empty = !items.length && !listed.length;
  const known = new Set(current.map((i) => i.id));
  const updates = items.filter((i) => known.has(i.id)).length;
  const copies = items.reduce((n, i) => n + i.quantity, 0);
  const apply = async () => {
    await repo.importData(data, mode);
    if (pending.kind === 'json' && mode === 'replace') await repo.saveSettings(pending.settings);
    toast('Importação concluída');
    onClose();
  };
  return (
    <Sheet title="Conferir importação" onClose={onClose} footer={<>
      <button type="button" className={`btn ${mode === 'replace' ? 'danger' : 'primary'}`} disabled={empty} onClick={() => void apply()}>{mode === 'replace' ? 'Substituir minha coleção' : 'Importar'}</button>
      <button type="button" className="btn" onClick={onClose}>Cancelar</button></>}>
      <p>{plural(copies, 'carta', 'cartas')} em {plural(items.length, 'lote', 'lotes')}{pending.kind === 'json' && pending.exportedAt && `, de um backup de ${dateTime(pending.exportedAt)}`}.{listed.length > 0 && ` Também: ${listed.join(', ')}.`}</p>
      {pending.kind === 'json' && !pending.data.sealed && <p className="hint">Este backup é da primeira versão do app: só mexe nas cartas. Selados, desejos, pastas, decks e partidas ficam como estão.</p>}
      {pending.kind === 'json' && pending.data.sealed && !pending.data.decks && <p className="hint">Este backup é de antes dos decks. Os decks e as partidas que você tem ficam como estão.</p>}
      {pending.kind === 'json' && pending.data.decks && !pending.data.matches && <p className="hint">Este backup é de antes do registro de partidas. As que você tem ficam como estão.</p>}
      {current.length > 0 && <>
        <Segmented label="Como importar" value={mode} options={[['merge', 'Juntar'], ['replace', 'Substituir tudo']]} onChange={setMode} />
        <p className="hint">{mode === 'merge' ? `${plural(items.length - updates, 'lote novo', 'lotes novos')} e ${plural(updates, 'já existente, que será atualizado', 'já existentes, que serão atualizados')}. O resto da coleção fica como está.` : `Sua coleção atual, com ${plural(current.length, 'lote', 'lotes')}, será apagada e trocada pelo arquivo.${pending.kind === 'json' && pending.data.sealed ? ` Selados, desejos, pastas${pending.data.decks ? ', decks' : ''}${pending.data.matches ? ', partidas' : ''} e registro diário também.` : ''}`}</p>
      </>}
      {cloud.link && <p className="hint">A sincronização está ligada: {mode === 'replace' ? 'a troca, com as exclusões, também vale' : 'o que entrar aqui também vai'} para os outros aparelhos.</p>}
      {pending.kind === 'csv' && pending.result.errors.length > 0 && <div className="notice"><p className="error">{plural(pending.result.errors.length, 'linha não pode', 'linhas não podem')} ser importadas:</p><ul>{pending.result.errors.slice(0, 50).map((e) => <li key={e.line}>Linha {e.line}: {e.reason}</li>)}</ul></div>}
      {pending.kind === 'csv' && pending.result.guessed.length > 0 && <div className="notice"><p>{plural(pending.result.guessed.length, 'linha não diz', 'linhas não dizem')} a variante. {pending.result.guessed.length === 1 ? 'Ela entra' : 'Elas entram'} como versão comum: {pending.result.guessed.slice(0, 20).map((g) => g.code).join(', ')}{pending.result.guessed.length > 20 && '…'}</p></div>}
    </Sheet>
  );
}

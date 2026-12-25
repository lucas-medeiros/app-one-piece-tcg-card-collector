import { useState, type FormEvent } from 'react';
import { repo, useApp } from '../data/store';
import { connect, inspect } from '../data/useCloud';
import { parseRepoName } from '../domain/merge';
import { toast } from './bits';
import { dateTime, plural } from './labels';
import { Sheet } from './Sheet';

const NEW_REPO = 'https://github.com/new?name=conves-dados&visibility=private';
/** O dono do site é, no uso normal, o dono do repositório de dados: em `ana.github.io`, sugere `ana/conves-dados`. */
const SUGGESTED = /^([a-z0-9-]+)\.github\.io$/.exec(location.hostname)?.[1];
const NEW_TOKEN = 'https://github.com/settings/personal-access-tokens/new?name=Conv%C3%A9s&description=Sincronizar+a+cole%C3%A7%C3%A3o&expires_in=366&contents=write';

export function CloudPanel() {
  const { cloud } = useApp();
  const [form, setForm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { link } = cloud;
  return (
    <section className="panel" aria-label="Sincronização"><h2>Sincronizar aparelhos</h2>
      {link ? <>
        <p>Ligada a <a href={`https://github.com/${link.repo}`} target="_blank" rel="noreferrer">{link.repo}</a>. {link.lastSyncAt ? `Última sincronização: ${dateTime(link.lastSyncAt)}.` : 'Ainda não sincronizou.'}</p>
        {link.error && <p className={cloud.needsYou ? 'error' : 'hint'} role={cloud.needsYou ? 'alert' : undefined}>{link.error} {cloud.needsYou ? 'Suas cartas continuam salvas aqui.' : 'O app tenta de novo sozinho, e nada se perde.'}</p>}
        <div className="actions"><button type="button" className="btn primary" disabled={cloud.busy} onClick={() => void cloud.run()}>{cloud.busy ? 'Sincronizando…' : 'Sincronizar agora'}</button>
          <button type="button" className="btn" onClick={() => setForm(true)}>Trocar token</button>
          <button type="button" className="btn" onClick={() => (leaving ? void repo.disconnectCloud().then(() => { setLeaving(false); toast('Sincronização desligada'); }) : setLeaving(true))}>{leaving ? 'Confirmar desligamento' : 'Desligar'}</button></div>
        <p className="hint">{leaving ? 'O token é apagado deste aparelho. As cartas continuam aqui e no GitHub.' : 'Acontece ao abrir o app e logo depois de cada mudança. Tema, moeda e câmbio são de cada aparelho.'}</p>
      </> : <>
        <p>Use a mesma coleção no celular e no computador. Os dados ficam em um repositório privado seu no GitHub, sem custo.</p>
        <button type="button" className="btn" onClick={() => setForm(true)}>Ligar sincronização</button>
      </>}
      {form && <ConnectSheet current={link?.repo ?? ''} onClose={() => setForm(false)} />}
    </section>
  );
}

function ConnectSheet({ current, onClose }: { current: string; onClose: () => void }) {
  const { items, decks } = useApp();
  const [name, setName] = useState(current || (SUGGESTED ? `${SUGGESTED}/conves-dados` : ''));
  const [token, setToken] = useState('');
  const [found, setFound] = useState<{ copies: number; decks: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mine = items.reduce((n, i) => n + i.quantity, 0);

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await work(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const finish = (theirs: boolean) => attempt(async () => {
    await connect(repo, parseRepoName(name)!, token.trim(), theirs);
    toast('Sincronização ligada');
    onClose();
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const target = parseRepoName(name);
    if (!target) return setError('Escreva o repositório como usuario/conves-dados.');
    if (!token.trim()) return setError('Cole o token.');
    void attempt(async () => {
      const there = await inspect(repo, target, token.trim());
      if (there && (there.copies || there.decks) && (mine || decks.length)) setFound(there);
      else await finish(false);
    });
  };
  const count = (copies: number, d: number) => `${plural(copies, 'carta', 'cartas')}${d ? ` e ${plural(d, 'deck', 'decks')}` : ''}`;

  if (found) return (
    <Sheet title="Os dois lados têm dados" onClose={onClose} footer={<><button type="button" className="btn primary" disabled={busy} onClick={() => void finish(false)}>{busy ? 'Ligando…' : 'Juntar os dois'}</button><button type="button" className="btn danger" disabled={busy} onClick={() => void finish(true)}>Ficar só com o do GitHub</button></>}>
      <p><b>Neste aparelho:</b> {count(mine, decks.length)}.<br /><b>No GitHub:</b> {count(found.copies, found.decks)}.</p>
      <p>Juntar mantém tudo. Se você cadastrou as mesmas cartas à mão nos dois aparelhos, elas ficam em dobro; nesse caso, fique só com o do GitHub.</p>
      <p className="hint">Ficar só com o do GitHub apaga o que há neste aparelho, inclusive desejos, pastas, selados e partidas. Se tiver dúvida, cancele e faça um backup antes.</p>
      {error && <p className="error" role="alert">{error}</p>}
    </Sheet>
  );
  return (
    <Sheet title={current ? 'Trocar token' : 'Ligar sincronização'} onClose={onClose}>
      <form className="lot-editor" onSubmit={submit} noValidate>
        <ol className="steps">
          {!current && <li><b>Crie um repositório privado.</b> <a href={NEW_REPO} target="_blank" rel="noreferrer">Abrir no GitHub</a><small>No segundo aparelho, pule: o repositório é o mesmo.</small></li>}
          <li><b>Crie um token só para ele.</b> <a href={NEW_TOKEN} target="_blank" rel="noreferrer">Abrir no GitHub</a><small>Em Repository access, marque Only select repositories e escolha o repositório. Em Permissions, confira Contents: Read and write. De preferência, um token por aparelho.</small></li>
          <li><b>Cole aqui.</b></li>
        </ol>
        <div className="form"><label className="wide">Repositório<input value={name} placeholder="usuario/conves-dados" autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false} onChange={(e) => { setName(e.target.value); setError(null); }} /></label>
          <label className="wide">Token<input type="password" value={token} placeholder="github_pat_…" autoComplete="off" onChange={(e) => { setToken(e.target.value); setError(null); }} /></label></div>
        <p className="hint">O token fica só neste aparelho e não entra no backup.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="actions"><button type="submit" className="btn primary" disabled={busy}>{busy ? 'Conferindo…' : 'Ligar'}</button><button type="button" className="btn" onClick={onClose}>Cancelar</button></div>
      </form>
    </Sheet>
  );
}

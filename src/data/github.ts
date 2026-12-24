/** Guarda um arquivo num repositório do GitHub, direto do navegador. Trocar de serviço é escrever outra `CloudFile`. */
export interface CloudFile {
  /** Confere se dá para usar o destino; lança o motivo se não der. */
  check(): Promise<void>;
  /** null se o arquivo ainda não existe. */
  read(): Promise<{ sha: string; text: string } | null>;
  /** `sha` é a versão lida; se outro aparelho gravou depois, lança 'conflict' e nada muda. Devolve a versão nova. */
  write(text: string, sha: string | null, message: string): Promise<string>;
}

export type CloudErrorKind = 'offline' | 'busy' | 'auth' | 'permission' | 'missing' | 'public' | 'conflict' | 'data';
export class CloudError extends Error {
  constructor(public kind: CloudErrorKind, message: string) { super(message); }
}

export const FILE = 'conves.json';
const API = 'https://api.github.com';

export function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
export const fromBase64 = (b: string) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

export class GithubFile implements CloudFile {
  constructor(private repo: string, private token: string, private request: typeof fetch = (...a) => fetch(...a)) {}

  private async call(path: string, init: RequestInit = {}, accept = 'application/vnd.github+json'): Promise<Response> {
    let r: Response;
    try {
      // no-store: o GitHub deixa a resposta valer por um minuto, e uma versão velha viraria conflito.
      r = await this.request(`${API}/repos/${this.repo}${path}`, { ...init, cache: 'no-store', headers: { Accept: accept, Authorization: `Bearer ${this.token}` } });
    } catch { throw new CloudError('offline', 'Sem conexão com o GitHub.'); }
    if (r.ok || r.status === 404) return r;
    if (r.status === 401) throw new CloudError('auth', 'O GitHub recusou o token. Ele pode ter vencido ou sido revogado.');
    if (r.status === 429 || (r.status === 403 && (r.headers.get('x-ratelimit-remaining') === '0' || r.headers.has('retry-after'))) || r.status >= 500) throw new CloudError('busy', 'O GitHub pediu para esperar um pouco.');
    if (r.status === 403) throw new CloudError('permission', 'O token não tem permissão de escrita. Ele precisa de "Contents: Read and write" neste repositório.');
    if (r.status === 409 || r.status === 422) throw new CloudError('conflict', 'Outro aparelho gravou ao mesmo tempo.');
    throw new CloudError('busy', `O GitHub respondeu com o erro ${r.status}.`);
  }

  async check() {
    const r = await this.call('');
    if (r.status === 404) throw new CloudError('missing', 'Repositório não encontrado. Confira o nome e se o token dá acesso a ele.');
    const info = (await r.json()) as { private?: unknown };
    if (info.private !== true) throw new CloudError('public', 'Este repositório é público, e qualquer pessoa veria sua coleção. Use um privado.');
  }

  async read() {
    const r = await this.call(`/contents/${FILE}`, {}, 'application/vnd.github.object+json');
    if (r.status === 404) return null;
    const f = (await r.json()) as { sha: string; content: string; encoding: string };
    if (f.encoding === 'base64') return { sha: f.sha, text: fromBase64(f.content) };
    // Acima de 1 MB o conteúdo não vem junto. Buscar pelo sha garante que é o da mesma versão.
    const blob = await this.call(`/git/blobs/${f.sha}`);
    if (blob.status === 404) throw new CloudError('busy', 'O GitHub ainda não liberou o arquivo.');
    return { sha: f.sha, text: fromBase64(((await blob.json()) as { content: string }).content) };
  }

  async write(text: string, sha: string | null, message: string) {
    const r = await this.call(`/contents/${FILE}`, { method: 'PUT', body: JSON.stringify({ message, content: toBase64(text), ...(sha && { sha }) }) });
    if (r.status === 404) throw new CloudError('permission', 'O GitHub não deixou gravar. O token precisa de "Contents: Read and write" neste repositório.');
    return ((await r.json()) as { content: { sha: string } }).content.sha;
  }
}

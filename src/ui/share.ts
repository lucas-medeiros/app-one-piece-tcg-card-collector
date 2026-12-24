import { toast } from './bits';

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast('Lista copiada');
  } catch {
    toast('O navegador não deixou copiar. Selecione o texto da lista.');
  }
}

/** No celular abre a folha de compartilhamento (dá para salvar em Arquivos); no desktop, baixa. */
export async function saveFile(name: string, type: string, body: string): Promise<boolean> {
  const file = new File([body], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
    }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  return true;
}

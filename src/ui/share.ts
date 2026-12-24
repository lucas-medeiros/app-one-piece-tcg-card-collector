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
export const saveFile = (name: string, type: string, body: string) => saveFiles([new File([body], name, { type })]);

export async function saveFiles(files: File[]): Promise<boolean> {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
      return true;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
    }
  }
  for (const file of files) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
  }
  return true;
}

import { Sheet } from './Sheet';
import { copyText, saveFile } from './share';

export function TextSheet({ title, text, fileName, onClose }: { title: string; text: string; fileName: string; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose} footer={<>
      <button type="button" className="btn primary" onClick={() => void copyText(text)}>Copiar lista</button>
      <button type="button" className="btn" onClick={() => void saveFile(fileName, 'text/plain', text)}>Salvar como .txt</button>
    </>}>
      <pre className="text-list" tabIndex={0}>{text}</pre>
    </Sheet>
  );
}

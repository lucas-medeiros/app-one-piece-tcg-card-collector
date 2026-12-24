import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../data/store';
import { cardsIn, imagePages, MAX_IMAGES, PER_IMAGE, shareText, totalText, type ShareList } from '../domain/share';
import { Segmented } from './bits';
import { date, plural } from './labels';
import { copyText, saveFile, saveFiles } from './share';
import { Sheet } from './Sheet';
import { drawCards } from './shareImage';
import { useMoney } from './useMoney';

/** Manda uma lista de cartas como imagem ou texto. As imagens ficam prontas antes do toque: o celular só abre o compartilhamento logo depois dele. */
export function ShareSheet({ title, cards, fileName, onClose }: ShareList & { fileName: string; onClose: () => void }) {
  const { stored, pricing } = useApp();
  const m = useMoney();
  const [mode, setMode] = useState<'image' | 'text'>('image');
  const [prices, setPrices] = useState(false);
  // A lista de quando o painel abriu: refazer as imagens a cada mudança no banco não ajuda ninguém.
  const [list] = useState({ title, cards });
  const source = `Preços: ${stored.prices.source}, ${date(stored.prices.updatedAt)}`;
  const { currency } = pricing;
  const pages = useMemo(() => imagePages(list.cards), [list]);
  const [images, setImages] = useState<{ file: File; url: string }[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (mode !== 'image') return;
    let alive = true;
    const made: { file: File; url: string }[] = [];
    setImages(null);
    setFailed(false);
    void (async () => {
      const money = prices ? m.format : null;
      for (const [i, page] of pages.entries()) {
        const subtitle = [plural(cardsIn(list.cards), 'carta', 'cartas'), prices && totalText(list.cards, m.format), pages.length > 1 && `imagem ${i + 1} de ${pages.length}`].filter(Boolean).join(' · ');
        const blob = await drawCards(page, list.title, subtitle, prices ? source : 'Feito no Convés, app não oficial', money);
        if (!alive) return;
        made.push({ file: new File([blob], `${fileName}${pages.length > 1 ? `-${i + 1}` : ''}.jpg`, { type: 'image/jpeg' }), url: URL.createObjectURL(blob) });
      }
      setImages(made);
    })().catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; made.forEach((x) => URL.revokeObjectURL(x.url)); };
    // m.format muda a cada desenho da tela; o que importa é a moeda.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, prices, pages, list, fileName, currency]);

  const text = shareText(list, prices ? m.format : null, source);
  const left = list.cards.length - PER_IMAGE * MAX_IMAGES;
  return (
    <Sheet title="Compartilhar" onClose={onClose} footer={mode === 'image'
      ? <button type="button" className="btn primary" disabled={!images} onClick={() => void saveFiles(images!.map((x) => x.file))}>{images ? images.length > 1 ? `Compartilhar ${images.length} imagens` : 'Compartilhar imagem' : failed ? 'Não foi possível criar' : 'Criando imagem…'}</button>
      : <><button type="button" className="btn primary" onClick={() => void copyText(text)}>Copiar texto</button><button type="button" className="btn" onClick={() => void saveFile(`${fileName}.txt`, 'text/plain', text)}>Salvar como .txt</button></>}>
      <div className="toolbar"><Segmented label="Formato" value={mode} options={[['image', 'Imagem'], ['text', 'Texto']]} onChange={setMode} />
        <label className="check"><input type="checkbox" checked={prices} onChange={(e) => setPrices(e.target.checked)} />Mostrar preços</label></div>
      {mode === 'text' ? <pre className="text-list" tabIndex={0}>{text}</pre> : <>
        {left > 0 && <p className="hint">As imagens mostram as primeiras {PER_IMAGE * MAX_IMAGES} cartas da lista. O texto leva todas.</p>}
        {failed && <p className="error" role="alert">O navegador não criou a imagem. Use o texto.</p>}
        <div className="share-pages">{images?.map((x, i) => <img key={x.url} src={x.url} alt={`Imagem ${i + 1}: ${list.title}`} />)}</div></>}
    </Sheet>
  );
}

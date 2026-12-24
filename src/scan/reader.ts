import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url';
import dataPath from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
import { CAP, CAP_RATIO, findCodeLines, REGION, toGray } from './codeLine';
import { CARD_RATIO, type CardRect } from './framing';
import { readCodes, WHITELIST } from './readCode';

export interface CodeReader {
  /** Procura o código no canto da carta que está em `card`, em pixels da imagem. */
  read: (image: CanvasImageSource, card: CardRect) => Promise<string[]>;
  close: () => void;
}

/** Tudo roda no aparelho. Os arquivos do OCR vêm do próprio site, só quando o scanner abre, e ficam guardados (vite.config.ts). */
export async function openReader(exists: (code: string) => boolean): Promise<CodeReader> {
  const { createWorker, PSM } = await import('tesseract.js');
  const url = (path: string) => new URL(path, location.href).href;
  const worker = await createWorker('eng', 1, {
    workerPath: url(workerPath), corePath: url(corePath), langPath: url(dataPath).replace(/\/[^/]*$/, ''), workerBlobURL: false, cacheMethod: 'none',
  });
  await worker.setParameters({ tessedit_char_whitelist: WHITELIST, tessedit_pageseg_mode: PSM.SINGLE_LINE, user_defined_dpi: '300' });

  const cardWidth = CAP / CAP_RATIO;
  const region = document.createElement('canvas'), line = document.createElement('canvas');
  region.width = Math.round(cardWidth * REGION.width);
  region.height = Math.round(cardWidth * CARD_RATIO * REGION.height);
  const view = region.getContext('2d', { willReadFrequently: true })!, ink = line.getContext('2d')!;

  return {
    async read(image, card) {
      const k = card.width, h = card.width * CARD_RATIO;
      view.fillStyle = '#777';
      view.fillRect(0, 0, region.width, region.height);
      view.drawImage(image, card.x + k * REGION.x, card.y + h * REGION.y, k * REGION.width, h * REGION.height, 0, 0, region.width, region.height);
      const lines = findCodeLines(toGray(view.getImageData(0, 0, region.width, region.height).data, region.width, region.height));
      for (const l of lines) {
        const pixels = new ImageData(l.width, l.height);
        for (let i = 0; i < l.data.length; i++) pixels.data.set([l.data[i]!, l.data[i]!, l.data[i]!, 255], i * 4);
        line.width = l.width;
        line.height = l.height;
        ink.putImageData(pixels, 0, 0);
        const codes = readCodes((await worker.recognize(line)).data.text, exists);
        if (codes.length) return codes;
      }
      return [];
    },
    close: () => void worker.terminate(),
  };
}

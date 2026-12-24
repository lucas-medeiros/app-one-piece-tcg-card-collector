/** Contas de enquadramento: onde a moldura fica na tela e que pedaço do vídeo está atrás dela. */
export interface Size { width: number; height: number }
export interface CardRect { x: number; y: number; width: number }

export const CARD_RATIO = 88 / 63;

/** A moldura mostra a parte de baixo da carta, onde está o código; o topo pode passar da tela. */
export function guideIn(view: Size): CardRect {
  const width = view.width * 0.86;
  return { x: (view.width - width) / 2, y: view.height * 0.92 - width * CARD_RATIO, width };
}

/** Leva um retângulo da tela para os pixels do vídeo, que preenche a área (como `object-fit: cover`) e pode estar ampliado pelo centro. */
export function toVideo(rect: CardRect, view: Size, video: Size, zoom: number): CardRect {
  const scale = Math.max(view.width / video.width, view.height / video.height) * zoom;
  return {
    x: video.width / 2 + (rect.x - view.width / 2) / scale,
    y: video.height / 2 + (rect.y - view.height / 2) / scale,
    width: rect.width / scale,
  };
}

/** Numa foto não há moldura: supõe a carta no centro, ocupando cada vez menos da imagem. */
export const photoGuesses = (photo: Size): CardRect[] => [1, 0.88, 0.76, 0.66, 0.57, 0.49, 0.42].map((f) => {
  const width = Math.min(photo.width, photo.height / CARD_RATIO) * f;
  return { x: (photo.width - width) / 2, y: (photo.height - width * CARD_RATIO) / 2, width };
});

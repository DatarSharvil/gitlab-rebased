import type { ShareCardFigures } from '../../figures/shareCard';
import { BANNER_SIZE, bannerDrawing, cardDrawing } from '../../index/game/end/cardDrawing';
import { type CardFontFiles, cardFaces, drawingSvg, facesMeasure } from './cardSvg';

export const SHARE_CARD_WIDTH = BANNER_SIZE.width;
export const SHARE_CARD_HEIGHT = BANNER_SIZE.height;

export type ShareCardAssets = CardFontFiles;

export const shareCardSvg = ({ card, picks }: ShareCardFigures, assets: ShareCardAssets): string => {
  const faces = cardFaces(assets);
  return drawingSvg(bannerDrawing(card, picks, facesMeasure(faces)), faces);
};

export const cardImageSvg = ({ card, picks }: ShareCardFigures, assets: ShareCardAssets, scale = 2): string => {
  const faces = cardFaces(assets);
  return drawingSvg(cardDrawing(card, picks, facesMeasure(faces), scale), faces);
};

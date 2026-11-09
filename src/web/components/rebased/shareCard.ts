import type { ShareCardFigures } from '../../figures/shareCard';
import { BANNER_SIZE, bannerDrawing, cardDrawing } from '../../index/game/end/cardDrawing';
import { FIRST_PICKS } from '../../index/game/end/endCard';
import { type CardFontFiles, cardFaces, drawingSvg, facesMeasure } from './cardSvg';

export const SHARE_CARD_WIDTH = BANNER_SIZE.width;
export const SHARE_CARD_HEIGHT = BANNER_SIZE.height;

export type ShareCardAssets = CardFontFiles;

export const shareCardSvg = ({ card }: ShareCardFigures, assets: ShareCardAssets): string => {
  const faces = cardFaces(assets);
  return drawingSvg(bannerDrawing(card, FIRST_PICKS, facesMeasure(faces)), faces);
};

export const cardImageSvg = ({ card }: ShareCardFigures, assets: ShareCardAssets, scale = 2): string => {
  const faces = cardFaces(assets);
  return drawingSvg(cardDrawing(card, FIRST_PICKS, facesMeasure(faces), scale), faces);
};

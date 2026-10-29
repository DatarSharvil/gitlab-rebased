import type { ShareCardFigures } from '../../figures/shareCard';
import { roadCardLandscape } from '../../index/frames/roadCardCanvas';
import { type CardFontFiles, cardFaces, facesMeasure, roadCardMarkup } from '../../index/frames/roadCardSvg';
import { BG, css } from '../../index/palette';

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

export type ShareCardAssets = CardFontFiles;

export const shareCardSvg = ({ year, card }: ShareCardFigures, assets: ShareCardAssets): string => {
  const faces = cardFaces(assets);
  const drawing = roadCardLandscape(card, year, facesMeasure(faces), SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" viewBox="0 0 ${SHARE_CARD_WIDTH} ${SHARE_CARD_HEIGHT}">`,
    `<rect width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" fill="${css(BG)}"/>`,
    roadCardMarkup(drawing, faces),
    '</svg>',
  ].join('');
};

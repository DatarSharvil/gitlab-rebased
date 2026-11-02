import type { ShareCardFigures } from '../../figures/shareCard';
import { roadCardLandscape } from '../../index/frames/roadCardDrawing';
import { type CardFontFiles, cardFaces, roadCardSvg } from '../../index/frames/roadCardSvg';

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

export type ShareCardAssets = CardFontFiles;

export const shareCardSvg = ({ card }: ShareCardFigures, assets: ShareCardAssets): string =>
  roadCardSvg(roadCardLandscape(card, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT), cardFaces(assets));

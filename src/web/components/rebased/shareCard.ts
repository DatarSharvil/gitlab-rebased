import type { ShareCardFigures } from '../../figures/shareCard';
import { shownCopy } from '../../index/frames/frameCopy';
import { type CardFont, roadCardDrawing } from '../../index/frames/roadCardCanvas';
import {
  type CardFaces,
  type CardFontFiles,
  cardFaces,
  facesMeasure,
  roadCardMarkup,
  textOutline,
} from '../../index/frames/roadCardSvg';
import { yourCardCopy } from '../../index/frames/yourCardFrame';
import { BG, css, INK, MUTED_INK, TANUKI_ORANGE } from '../../index/palette';

export const SHARE_CARD_WIDTH = 1200;
export const SHARE_CARD_HEIGHT = 630;

export type ShareCardAssets = CardFontFiles;

const PAD = 56;
const GAP = 64;
const CARD_MARGIN = 72;
const CARD_WIDTH = 840;
const EYEBROW: CardFont = { family: 'mono', weight: 400, size: 20 };
const HEADLINE: CardFont = { family: 'sans', weight: 600, size: 76 };
const LEADING = 0.98;

interface Word {
  text: string;
  key: boolean;
}

const wordsOf = (): Word[] =>
  shownCopy(yourCardCopy()).headline.flatMap((phrase) => {
    const [text, key] = typeof phrase === 'string' ? [phrase, false] : [phrase.text, phrase.key];
    return text.split(/(?<= )/).flatMap((word) => (word ? [{ text: word, key }] : []));
  });

const linesOf = (words: readonly Word[], room: number, width: (text: string) => number): Word[][] => {
  const lines: Word[][] = [[]];
  let used = 0;
  for (const word of words) {
    const line = lines[lines.length - 1] ?? [];
    const wide = width(word.text.trimEnd());
    if (line.length && used + wide > room) {
      lines.push([word]);
      used = width(word.text);
    } else {
      line.push(word);
      used += width(word.text);
    }
  }
  return lines;
};

const headlineSvg = (faces: CardFaces, x: number, middle: number, room: number): string => {
  const spacing = -HEADLINE.size * 0.04;
  const width = (text: string) => facesMeasure(faces)(text, HEADLINE, spacing);
  const lines = linesOf(wordsOf(), room, width);
  const step = HEADLINE.size * LEADING;
  const top = middle - (step * (lines.length - 1)) / 2;
  return lines
    .flatMap((line, row) => {
      let along = x;
      return line.map(({ text, key }) => {
        const { d, width: wide } = textOutline(faces, text, HEADLINE, spacing, along, top + row * step);
        along += wide;
        return `<path d="${d}" fill="${css(key ? TANUKI_ORANGE : INK)}"/>`;
      });
    })
    .join('');
};

export const shareCardSvg = ({ year, card }: ShareCardFigures, assets: ShareCardAssets): string => {
  const faces = cardFaces(assets);
  const drawing = roadCardDrawing(card, year, facesMeasure(faces));
  const cardHeight = drawing.height - 2 * CARD_MARGIN;
  const scale = (SHARE_CARD_HEIGHT - 2 * PAD) / cardHeight;
  const cardLeft = SHARE_CARD_WIDTH - PAD - CARD_WIDTH * scale;
  const copyLeft = PAD + 16;
  const eyebrow = textOutline(faces, `REBASED ${year}`, EYEBROW, EYEBROW.size * 0.16, copyLeft, PAD + EYEBROW.size / 2);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" viewBox="0 0 ${SHARE_CARD_WIDTH} ${SHARE_CARD_HEIGHT}">`,
    `<rect width="${SHARE_CARD_WIDTH}" height="${SHARE_CARD_HEIGHT}" fill="${css(BG)}"/>`,
    `<path d="${eyebrow.d}" fill="${css(MUTED_INK)}"/>`,
    headlineSvg(faces, copyLeft, SHARE_CARD_HEIGHT / 2, cardLeft - GAP - copyLeft),
    `<g transform="translate(${cardLeft - CARD_MARGIN * scale} ${PAD - CARD_MARGIN * scale}) scale(${scale})">`,
    roadCardMarkup(drawing, faces),
    '</g></svg>',
  ].join('');
};

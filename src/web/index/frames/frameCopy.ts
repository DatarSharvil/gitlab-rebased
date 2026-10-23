import { formatFigure } from './frameFigure';

export const plural = (count: number, singular: string, many = `${singular}s`): string =>
  Math.abs(count) === 1 ? singular : many;

export const counted = (count: number, singular: string, many?: string): string =>
  `${formatFigure(count)} ${plural(count, singular, many)}`;

const ONES = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];

const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

export const inWords = (count: number): string => {
  if (!Number.isInteger(count) || count < 0 || count >= 100) return formatFigure(count);
  if (count < 20) return ONES[count] ?? formatFigure(count);
  const ones = count % 10;
  return `${TENS[Math.floor(count / 10)]}${ones ? `-${ONES[ones]}` : ''}`;
};

export const capitalised = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export type Figure = number | string | undefined;

export type Phrase = string | { figure: Figure; key?: boolean };

export interface FrameCopyText {
  headline: string;
  body: readonly (readonly Phrase[])[];
  fact?: string;
  caption?: readonly (readonly [key: string, value: Figure])[];
}

type ShownPhrase = string | { text: string; key: boolean };

interface ShownCopy {
  headline: string;
  body: ShownPhrase[][];
  fact?: string;
  caption: [key: string, value: string][];
}

const shownFigure = (figure: Figure): string | undefined =>
  typeof figure === 'number' ? formatFigure(figure) : figure;

const shownClause = (clause: readonly Phrase[]): ShownPhrase[] | undefined => {
  const shown: ShownPhrase[] = [];
  for (const phrase of clause) {
    if (typeof phrase === 'string') {
      shown.push(phrase);
      continue;
    }
    const text = shownFigure(phrase.figure);
    if (text === undefined) return undefined;
    shown.push({ text, key: phrase.key ?? false });
  }
  return shown;
};

export const shownCopy = ({ headline, body, fact, caption = [] }: FrameCopyText): ShownCopy => ({
  headline,
  body: body.map(shownClause).filter((clause) => clause !== undefined),
  ...(fact === undefined ? {} : { fact }),
  caption: caption.flatMap(([key, value]) => {
    const text = shownFigure(value);
    return text === undefined ? [] : [[key, text] as [string, string]];
  }),
});

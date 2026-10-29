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

export const shortened = (text: string, longest: number): string =>
  text.length > longest ? `${text.slice(0, longest - 1)}…` : text;

export type Figure = number | string | undefined;

export type Phrase = string | { figure: Figure; key?: boolean; dim?: boolean };

export interface FrameCopyText {
  headline: readonly Phrase[];
  body: readonly (readonly Phrase[])[];
}

export type ShownPhrase = string | { text: string; key: boolean; dim: boolean };

interface ShownCopy {
  headline: ShownPhrase[];
  body: ShownPhrase[][];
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
    shown.push({ text, key: phrase.key ?? false, dim: phrase.dim ?? false });
  }
  return shown;
};

export const shownCopy = ({ headline, body }: FrameCopyText): ShownCopy => ({
  headline: shownClause(headline) ?? [],
  body: body.map(shownClause).filter((clause) => clause !== undefined),
});

export const spoken = (phrases: readonly ShownPhrase[]): string =>
  phrases.map((phrase) => (typeof phrase === 'string' ? phrase : phrase.text)).join('');

import { formatFigure } from '../components/figureFormat';

export const plural = (count: number, singular: string): string => (Math.abs(count) === 1 ? singular : `${singular}s`);

export const counted = (count: number, singular: string): string => `${formatFigure(count)} ${plural(count, singular)}`;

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

const ORDINAL_ONES: Record<string, string> = {
  one: 'first',
  two: 'second',
  three: 'third',
  five: 'fifth',
  eight: 'eighth',
  nine: 'ninth',
  twelve: 'twelfth',
};

const ordinalOf = (word: string): string =>
  ORDINAL_ONES[word] ?? (word.endsWith('y') ? `${word.slice(0, -1)}ieth` : `${word}th`);

export const ordinalInWords = (count: number): string => {
  const words = inWords(count);
  if (!/^[a-z-]+$/.test(words)) {
    const teen = count % 100 >= 11 && count % 100 <= 13;
    return `${words}${teen ? 'th' : (['th', 'st', 'nd', 'rd'][count % 10] ?? 'th')}`;
  }
  const at = words.lastIndexOf('-') + 1;
  return `${words.slice(0, at)}${ordinalOf(words.slice(at))}`;
};

export type Figure = number | string | undefined;

export type Phrase = string | { figure: Figure; key?: boolean; dim?: boolean; href?: string };

export const linked = (href: string | undefined, ...phrases: Phrase[]): Phrase[] =>
  href === undefined
    ? phrases
    : phrases.map((phrase) => (typeof phrase === 'string' ? { figure: phrase, href } : { ...phrase, href }));

export interface LevelCopyText {
  headline: readonly Phrase[];
  body: readonly (readonly Phrase[])[];
  moment?: readonly Phrase[];
}

export type ShownPhrase = string | { text: string; key: boolean; dim: boolean; running?: boolean; href?: string };

const WEB_PAGE = /^https?:\/\//;

export interface LinkRun {
  href?: string;
  phrases: ShownPhrase[];
}

const unlinked = (phrase: ShownPhrase): { href?: string; plain: ShownPhrase } => {
  if (typeof phrase === 'string' || phrase.href === undefined) return { plain: phrase };
  const { href, ...plain } = phrase;
  return { href, plain };
};

export const linkRuns = (phrases: readonly ShownPhrase[]): LinkRun[] => {
  const runs: LinkRun[] = [];
  for (const phrase of phrases) {
    const { href, plain } = unlinked(phrase);
    const last = runs.at(-1);
    if (last && last.href === href) last.phrases.push(plain);
    else runs.push({ ...(href !== undefined && { href }), phrases: [plain] });
  }
  return runs;
};

interface ShownCopy {
  headline: ShownPhrase[];
  body: ShownPhrase[][];
  moment?: ShownPhrase[];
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
    const href = phrase.href !== undefined && WEB_PAGE.test(phrase.href) ? phrase.href : undefined;
    shown.push({ text, key: phrase.key ?? false, dim: phrase.dim ?? false, ...(href && { href }) });
  }
  return shown;
};

export const shownCopy = ({ headline, body, moment }: LevelCopyText): ShownCopy => {
  const shownMoment = moment && shownClause(moment);
  return {
    headline: shownClause(headline) ?? [],
    body: body.map(shownClause).filter((clause) => clause !== undefined),
    ...(shownMoment && { moment: shownMoment }),
  };
};

export const spoken = (phrases: readonly ShownPhrase[]): string =>
  phrases.map((phrase) => (typeof phrase === 'string' ? phrase : phrase.text)).join('');

import { counterLine } from '../levelCopy';
import { type ShownPhrase, shownCopy, spoken } from '../phrases';
import type { StoryLevel } from '../storyLevels';

export interface CaptionText {
  headline: ShownPhrase[];
  body: ShownPhrase[];
  moment: ShownPhrase[];
  counter: ShownPhrase[];
}

export interface ReadLine {
  id: string;
  text: string;
  href?: string;
  key?: boolean;
  from?: { left: number; top: number };
}

export const listed = (
  read: readonly ReadLine[],
  { id, text, href, key, unlisted }: Pick<ReadLine, 'id' | 'text' | 'href' | 'key'> & { unlisted?: boolean },
): ReadLine | undefined =>
  unlisted || read.some((line) => line.id === id)
    ? undefined
    : { id, text, ...(href ? { href } : {}), ...(key ? { key } : {}) };

export const unflown = (flown: Set<string>, lines: readonly ReadLine[]): ReadLine[] => {
  if (lines.length === 0) flown.clear();
  const fresh = lines.filter(({ id }) => !flown.has(id));
  for (const { id } of fresh) flown.add(id);
  return fresh;
};

const clauseText = (phrases: readonly ShownPhrase[]) => spoken(phrases);

const joined = (clauses: readonly ShownPhrase[][]): ShownPhrase[] =>
  clauses
    .flatMap((clause, index) => (index ? [' ', ...clause] : clause))
    .reduce<ShownPhrase[]>((text, phrase) => {
      const words = typeof phrase === 'string' || !phrase.href ? spoken([phrase]) : undefined;
      const last = text.at(-1);
      if (words === undefined) text.push(phrase);
      else if (typeof last === 'string') text[text.length - 1] = last + words;
      else text.push(words);
      return text;
    }, []);

export const captionOf = ({ copy }: Pick<StoryLevel, 'copy'>, done: boolean, counted?: number): CaptionText => {
  const shown = shownCopy(done && copy.payoff ? copy.payoff : copy.arrival);
  const tally = done && copy.tally ? shownCopy({ headline: [], body: copy.tally }).body : [];
  const counting = tally.length === 0 && counted !== undefined;
  const tallyLine = tally.length ? [tally.map(clauseText).join(' · ')] : [];
  return {
    headline: shown.headline,
    body: joined(shown.body),
    moment: shown.moment ? joined([shown.moment]) : [],
    counter: counting ? counterLine(copy.counter, counted) : tallyLine,
  };
};

export const captionTitle = ({ name, hud }: Pick<StoryLevel, 'name' | 'hud'>): string =>
  hud.sample ? `${hud.sample} · ${name}` : name;

export const headlineLands = ({ copy }: Pick<StoryLevel, 'copy'>): boolean =>
  copy.payoff !== undefined &&
  JSON.stringify(shownCopy(copy.payoff).headline) !== JSON.stringify(shownCopy(copy.arrival).headline);

export const arrivalAnnouncement = (story: Pick<StoryLevel, 'hud' | 'name' | 'copy'>) => {
  const { headline, body } = captionOf(story, false);
  const said = spoken(headline);
  const of = story.hud.sample ? ` of the ${story.hud.sample.toLowerCase()}` : '';
  return [`Level ${story.hud.number}${of}, ${story.name}.`, said && `${said}.`, spoken(body)].filter(Boolean).join(' ');
};

export const padded = (count: number) => String(count).padStart(2, '0');

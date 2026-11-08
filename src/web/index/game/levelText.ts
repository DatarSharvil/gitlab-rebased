import { type ShownPhrase, shownCopy, spoken } from '../frames/frameCopy';
import { counterLine } from '../levelCopy';
import type { StoryLevel } from '../storyLevels';

export interface CaptionText {
  headline: ShownPhrase[];
  body: string;
  counter: string;
}

const clauseText = (phrases: readonly ShownPhrase[]) => spoken(phrases);

export const captionOf = (
  { copy }: Pick<StoryLevel, 'copy'>,
  done: boolean,
  count: number | null = null,
): CaptionText => {
  const shown = shownCopy(done && copy.payoff ? copy.payoff : copy.arrival);
  const tally = done && copy.tally ? shownCopy({ headline: [], body: copy.tally }).body : [];
  return {
    headline: shown.headline,
    body: shown.body.map(clauseText).join(' '),
    counter: count !== null && copy.counter ? counterLine(copy.counter, count) : tally.map(clauseText).join(' · '),
  };
};

export const arrivalAnnouncement = (story: Pick<StoryLevel, 'hud' | 'name' | 'copy'>) => {
  const { headline, body } = captionOf(story, false);
  return `Level ${story.hud.number}, ${story.name}. ${spoken(headline)}. ${body}`;
};

export const padded = (count: number) => String(count).padStart(2, '0');

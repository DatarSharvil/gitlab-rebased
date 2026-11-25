import { counterLine } from '../levelCopy';
import { type ShownPhrase, shownCopy, spoken } from '../phrases';
import type { StoryLevel } from '../storyLevels';

export interface CaptionText {
  headline: ShownPhrase[];
  body: string;
  moment: string;
  counter: ShownPhrase[];
}

const clauseText = (phrases: readonly ShownPhrase[]) => spoken(phrases);

export const captionOf = ({ copy }: Pick<StoryLevel, 'copy'>, done: boolean, counted?: number): CaptionText => {
  const shown = shownCopy(done && copy.payoff ? copy.payoff : copy.arrival);
  const tally = done && copy.tally ? shownCopy({ headline: [], body: copy.tally }).body : [];
  const counting = tally.length === 0 && counted !== undefined;
  const tallyLine = tally.length ? [tally.map(clauseText).join(' · ')] : [];
  return {
    headline: shown.headline,
    body: shown.body.map(clauseText).join(' '),
    moment: shown.moment ? clauseText(shown.moment) : '',
    counter: counting ? counterLine(copy.counter, counted) : tallyLine,
  };
};

export const arrivalAnnouncement = (story: Pick<StoryLevel, 'hud' | 'name' | 'copy'>) => {
  const { headline, body } = captionOf(story, false);
  const said = spoken(headline);
  return [`Level ${story.hud.number}, ${story.name}.`, said && `${said}.`, body].filter(Boolean).join(' ');
};

export const padded = (count: number) => String(count).padStart(2, '0');

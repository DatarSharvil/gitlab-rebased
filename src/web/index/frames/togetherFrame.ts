import type { StoryFigures } from '../storyFigures';
import { capitalised, counted, type FrameCopyText, inWords, plural } from './frameCopy';

type Together = Pick<StoryFigures, 'uniqueCollaborators' | 'topCollaborators'>;

const closest = (count: number): string =>
  `${capitalised(inWords(count))} of them ${count === 1 ? 'was' : 'were'} with you the most.`;

export const togetherFrameCopy = ({ uniqueCollaborators, topCollaborators }: Together): FrameCopyText => {
  if (uniqueCollaborators <= 0) return { headline: 'No co-builders show in your public work.', body: [] };
  const stoodOut = topCollaborators.length;
  return {
    headline: 'And you were never alone.',
    body: [
      [{ figure: uniqueCollaborators, key: true }, ` ${plural(uniqueCollaborators, 'builder')}.`],
      ...(stoodOut > 0 && stoodOut < uniqueCollaborators ? [[closest(stoodOut)]] : []),
      ['Their work answered yours all year. Quite the conversation.'],
    ],
    fact: 'Gravity gathers scattered stars into galaxies. Good teams do too.',
    caption: [['co_builders', uniqueCollaborators]],
  };
};

export const closestCollaborators = (people: StoryFigures['topCollaborators']) =>
  people.length
    ? {
        intro: 'Your closest collaborators, by exchanges:',
        people: people.map(({ username, exchanges }) => `${username}, ${counted(exchanges, 'exchange')}`),
      }
    : undefined;

import type { LevelCopy } from './levelCopy';
import type { LevelCopyText, Phrase } from './phrases';

const THIRD_PERSON: Readonly<Record<string, string>> = {
  are: 'is',
  do: 'does',
  earn: 'earns',
  have: 'has',
  leave: 'leaves',
  make: 'makes',
  merge: 'merges',
  ship: 'ships',
  walk: 'walks',
  were: 'was',
  work: 'works',
};

const FIXED: readonly [RegExp, string][] = [
  [/\bBehind you\b/g, 'Behind the runner'],
  [/\bYou still had the final say\b/g, 'The sample year’s author still had the final say'],
  [/\bis where you did most of the year’s work\b/g, 'is where most of the sample year’s work happened'],
  [/\byour time\b/g, 'the sample year’s time'],
  [/\bso are you\b/g, 'so is it'],
  [/\bof your year\b/g, 'of the sample year’s work'],
  [/\byou walked into this year\b/g, 'the sample year reached'],
  [/\bthe work you left in it\b/g, 'the work left in it'],
  [/\bmerge request of yours\b/g, 'merge request in the sample year'],
];

const SECOND_PERSON = /\b(yours|your|you)\b(\s+)?(still\s+)?([a-z]+)?/gi;

const capitalised = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

interface Naming {
  named: boolean;
}

const nounFor = (word: string, object: boolean, naming: Naming): string => {
  const first = !naming.named;
  naming.named = true;
  const said = word.toLowerCase();
  if (said === 'yours') return 'the sample year’s';
  if (said === 'your') return first ? 'the sample year’s' : 'its';
  if (object) return first ? 'the sample year’s author' : 'its author';
  if (!first) return 'it';
  return word === 'You' ? 'this sample year' : 'the sample year';
};

const voiced = (text: string, naming: Naming): string =>
  FIXED.reduce((said, [pattern, replaced]) => said.replace(pattern, replaced), text).replace(
    SECOND_PERSON,
    (_, word: string, space = '', still = '', next = '', at: number, whole: string) => {
      const object = next === '' || /\b(to|by|for) $/.test(whole.slice(Math.max(0, at - 4), at));
      const noun = nounFor(word, object, naming);
      const shown = word.charAt(0) === 'Y' ? capitalised(noun) : noun;
      const verb = word.toLowerCase() === 'you' && !object ? (THIRD_PERSON[next] ?? next) : next;
      return `${shown}${space}${still}${verb}`;
    },
  );

const clauseVoiced = (clause: readonly Phrase[], naming: Naming): Phrase[] =>
  clause.map((phrase) =>
    typeof phrase === 'string'
      ? voiced(phrase, naming)
      : typeof phrase.figure === 'string'
        ? { ...phrase, figure: voiced(phrase.figure, naming) }
        : phrase,
  );

const textVoiced = ({ headline, body, moment }: LevelCopyText): LevelCopyText => {
  const naming = { named: false };
  return {
    headline: clauseVoiced(headline, naming),
    body: body.map((clause) => clauseVoiced(clause, naming)),
    ...(moment && { moment: clauseVoiced(moment, naming) }),
  };
};

const copyVoiced = ({ arrival, payoff, tally, counter, ...rest }: LevelCopy): LevelCopy => ({
  ...rest,
  arrival: textVoiced(arrival),
  ...(payoff && { payoff: textVoiced(payoff) }),
  ...(counter && { counter: { ...counter, unit: voiced(counter.unit, { named: false }) } }),
  ...(tally && { tally: tally.map((clause) => clauseVoiced(clause, { named: true })) }),
});

export const inTheSampleVoice = <Level extends { about: string; copy: LevelCopy; visitorCopy?: LevelCopy }>(
  level: Level,
): Level => ({
  ...level,
  about: voiced(level.about, { named: true }),
  copy: copyVoiced(level.copy),
  ...(level.visitorCopy && { visitorCopy: copyVoiced(level.visitorCopy) }),
});

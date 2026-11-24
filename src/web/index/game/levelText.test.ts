import { describe, expect, it } from 'vitest';
import { DUO_CASES, FIXTURE_YEAR, FIXTURES } from '../figureFixtures';
import { spoken } from '../phrases';
import { storyLevels } from '../storyLevels';
import { arrivalAnnouncement, captionOf } from './levelText';

const bootOf = () => {
  const [first] = storyLevels(FIXTURES.guardian.figures, {
    reader: FIXTURES.guardian.subject,
    gitlabYear: FIXTURE_YEAR,
  });
  if (!first) throw new Error('the run has no first level');
  return first;
};

describe('captionOf', () => {
  it('captions Boot with its arrival copy and no counter line until the terminal boots', () => {
    const caption = captionOf(bootOf(), false);
    expect(caption.counter).toEqual([]);
    expect(caption.body).toMatch(
      /this is your year on GitLab, in .+ levels\. Reach the end to see what kind of builder you are\.$/,
    );
  });

  it('prints the tally as one plain phrase, nothing in it set in bold', () => {
    const [line, ...rest] = captionOf(bootOf(), true).counter;
    expect({ plain: typeof line === 'string', rest }).toEqual({ plain: true, rest: [] });
  });

  it('prints the tally as the counter line once the level is done', () => {
    expect(spoken(captionOf(bootOf(), true).counter)).toMatch(
      /^mount runner · ok · link gitlab · ok · load fy\d\d · 36[56] days · ok$/,
    );
  });

  it("counts a counting level's objects in the counter line as they light, bundle and all", () => {
    const duo = storyLevels(DUO_CASES.heavy, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).find(
      ({ id }) => id === 'duo-bay',
    );
    if (!duo) throw new Error('no Duo bay');
    expect([spoken(captionOf(duo, false, 0).counter), spoken(captionOf(duo, true, 140).counter)]).toEqual([
      '0 of 140 reviewed with Duo, five per letter',
      '140 of 140 reviewed with Duo, five per letter',
    ]);
  });
});

describe('captionOf on a counted level', () => {
  const firstLight = () => {
    const found = storyLevels(FIXTURES.guardian.figures, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    }).find((level) => level.id === 'first-light');
    if (!found) throw new Error('the run has no First light');
    return found;
  };

  it('counts what the runner has read so far until the moment lands', () => {
    expect(spoken(captionOf(firstLight(), false, 9).counter)).toBe('9 of 24 hours read');
  });

  it('sets the running number apart from the rest of the counter line', () => {
    expect(captionOf(firstLight(), false, 9).counter).toEqual([
      { text: '9', key: false, dim: false, running: true },
      ' of 24 hours read',
    ]);
  });

  it('sets no figure of the tally apart once the moment lands', () => {
    expect(captionOf(firstLight(), true, 24).counter.every((phrase) => typeof phrase === 'string')).toBe(true);
  });

  it('swaps the count for the tally once the moment lands', () => {
    expect(spoken(captionOf(firstLight(), true, 24).counter)).toBe('12 to 18 lit · your most active hours');
  });
});

describe('arrivalAnnouncement', () => {
  it('announces the level number, name and copy', () => {
    expect(arrivalAnnouncement(bootOf())).toMatch(/^Level 1, Boot\. Rebased \d{4}\. @.+, this is your year/);
  });

  it('leaves out the parts a level arrives without, rather than speaking empty sentences', () => {
    const yourClass = storyLevels(FIXTURES.guardian.figures, {
      reader: FIXTURES.guardian.subject,
      gitlabYear: FIXTURE_YEAR,
    }).find(({ id }) => id === 'your-class');
    if (!yourClass) throw new Error('Your class is not in the run');
    expect(arrivalAnnouncement(yourClass)).toBe(`Level ${yourClass.hud.number}, Your class.`);
  });
});

import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from '../frames/figureFixtures';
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
    expect(caption.counter).toBe('');
    expect(caption.body).toMatch(
      /you wake in the lab under the old world\. One year of your work, .+ levels\. The way out is up\.$/,
    );
  });

  it('prints the tally as the counter line once the level is done', () => {
    expect(captionOf(bootOf(), true).counter).toMatch(
      /^mount runner · ok · link gitlab · ok · load fy\d\d · 36[56] days · ok$/,
    );
  });

  it('counts a counting level up against its total as the level fills, the bundle named', () => {
    const glow = storyLevels(FIXTURES.maximum.figures, {
      reader: FIXTURES.maximum.subject,
      gitlabYear: FIXTURE_YEAR,
    }).find(({ id }) => id === 'glow-water');
    if (!glow) throw new Error('Glow water is not in the run');

    expect(captionOf(glow, false, 0).counter).toBe('0 of 105 days, two per light');
    expect(captionOf(glow, true, 105).counter).toBe('105 of 105 days, two per light');
  });
});

describe('arrivalAnnouncement', () => {
  it('announces the level number, name and copy', () => {
    expect(arrivalAnnouncement(bootOf())).toMatch(/^Level 1, Boot\. Rebased \d{4}\. @.+, you wake/);
  });
});

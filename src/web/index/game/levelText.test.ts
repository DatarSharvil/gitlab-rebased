import { describe, expect, it } from 'vitest';
import { FIXTURE_YEAR, FIXTURES } from '../frames/figureFixtures';
import { type LevelId, storyLevels } from '../storyLevels';
import { arrivalAnnouncement, captionOf } from './levelText';

const levelOf = (id: LevelId, figures = FIXTURES.guardian.figures) => {
  const found = storyLevels(figures, { reader: FIXTURES.guardian.subject, gitlabYear: FIXTURE_YEAR }).find(
    (level) => level.id === id,
  );
  if (!found) throw new Error(`the run has no ${id} level`);
  return found;
};

const bootOf = () => levelOf('boot');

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

  it('counts a counting level up in its counter line as the world fills in', () => {
    expect(captionOf(levelOf('boardwalk'), false, 20).counter).toBe('20 of 34 planks laid');
    expect(captionOf(levelOf('boardwalk'), true, 34).counter).toBe('34 of 34 planks laid');
  });

  it('names the bundle in a heavy year’s counter line', () => {
    const heavy = levelOf('boardwalk', { ...FIXTURES.guardian.figures, totalMergedMRs: 390 });
    expect(captionOf(heavy, false, 370).counter).toBe('370 of 390 changes, ten per plank');
  });
});

describe('arrivalAnnouncement', () => {
  it('announces the level number, name and copy', () => {
    expect(arrivalAnnouncement(bootOf())).toMatch(/^Level 1, Boot\. Rebased \d{4}\. @.+, you wake/);
  });
});

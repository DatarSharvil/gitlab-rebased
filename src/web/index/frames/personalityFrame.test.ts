import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { FIGURES, PERSONALITIES, withheld } from './figureFixtures';
import { framePersonality, personalityBlocks } from './personalityFrame';

const WITHOUT_DIFF_STATS = withheld('diffStats');

describe('the personality frame blocks', () => {
  const blocks = (figures: typeof FIGURES.typical, capabilities = EVERY_CAPABILITY) =>
    personalityBlocks({ ...figures, capabilities });

  it('light every merge request the reader authored or reviewed, and say so', () => {
    expect(blocks(FIGURES.typical)).toEqual({
      value: 142,
      label: 'A grid lit in proportion to 142 merge requests authored or reviewed',
    });
  });

  it('name one merge request in the singular', () => {
    expect(blocks({ ...FIGURES.zero, totalAuthoredMRs: 1 }).label).toBe(
      'A grid lit in proportion to 1 merge request authored or reviewed',
    );
  });

  it('group large figures as the frame figures do', () => {
    expect(blocks(FIGURES.large).label).toBe(
      'A grid lit in proportion to 2,000,000 merge requests authored or reviewed',
    );
  });

  it('stay unlit, and say why, when diff statistics are withheld', () => {
    expect(blocks(FIGURES.typical, WITHOUT_DIFF_STATS)).toEqual({
      value: 0,
      label: 'An unlit grid: this report does not include diff statistics',
    });
  });
});

describe('the personality the frame names', () => {
  it('is the reader’s code personality when the report counts lines', () => {
    expect(framePersonality(PERSONALITIES.builder, EVERY_CAPABILITY)?.title).toBe('The Builder');
  });

  it('is none when diff statistics are withheld, rather than one read from lines counted as 0', () => {
    expect(framePersonality(PERSONALITIES.builder, WITHOUT_DIFF_STATS)).toBeNull();
  });
});

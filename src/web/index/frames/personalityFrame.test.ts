import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { FIGURES, PERSONALITIES, withheld } from './figureFixtures';
import { framePersonality, personalityVisualisation } from './personalityFrame';

const WITHOUT_DIFF_STATS = withheld('diffStats');

describe('the personality frame visualisation', () => {
  it('fills with every merge request the reader authored or reviewed', () => {
    expect(personalityVisualisation(FIGURES.typical, EVERY_CAPABILITY).value).toBe(142);
  });

  it('says what the grid stands for', () => {
    expect(personalityVisualisation(FIGURES.typical, EVERY_CAPABILITY).visualisationLabel).toBe(
      'A grid lit in proportion to 142 merge requests authored or reviewed',
    );
  });

  it('names one merge request in the singular', () => {
    const one = { ...FIGURES.zero, totalAuthoredMRs: 1 };
    expect(personalityVisualisation(one, EVERY_CAPABILITY).visualisationLabel).toBe(
      'A grid lit in proportion to 1 merge request authored or reviewed',
    );
    expect(personalityVisualisation(one, EVERY_CAPABILITY).caption).toBe('1 merge request authored, 0 reviewed');
  });

  it('splits the total into authored and reviewed under the grid', () => {
    expect(personalityVisualisation(FIGURES.typical, EVERY_CAPABILITY).caption).toBe(
      '39 merge requests authored, 103 reviewed',
    );
    expect(personalityVisualisation(FIGURES.one, EVERY_CAPABILITY).caption).toBe(
      '1 merge request authored, 1 reviewed',
    );
  });

  it('groups large figures as the frame figures do', () => {
    const { visualisationLabel, caption } = personalityVisualisation(FIGURES.large, EVERY_CAPABILITY);
    expect(visualisationLabel).toBe('A grid lit in proportion to 2,000,000 merge requests authored or reviewed');
    expect(caption).toBe('1,000,000 merge requests authored, 1,000,000 reviewed');
  });

  it('leaves the grid unlit, and says why, when diff statistics are withheld', () => {
    expect(personalityVisualisation(FIGURES.typical, WITHOUT_DIFF_STATS)).toEqual({
      value: 0,
      visualisationLabel: 'An unlit grid: this report does not include diff statistics',
      caption: '',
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

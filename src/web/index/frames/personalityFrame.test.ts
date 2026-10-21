import { describe, expect, it } from 'vitest';
import { FIGURES } from './figureFixtures';
import { personalityVisualisation } from './personalityFrame';

describe('the personality frame visualisation', () => {
  it('fills with every merge request the reader authored or reviewed', () => {
    expect(personalityVisualisation(FIGURES.typical).value).toBe(142);
  });

  it('says what the grid stands for', () => {
    expect(personalityVisualisation(FIGURES.typical).visualisationLabel).toBe(
      'A grid lit in proportion to 142 merge requests authored or reviewed',
    );
  });

  it('names one merge request in the singular', () => {
    const one = { ...FIGURES.zero, totalAuthoredMRs: 1 };
    expect(personalityVisualisation(one).visualisationLabel).toBe(
      'A grid lit in proportion to 1 merge request authored or reviewed',
    );
    expect(personalityVisualisation(one).caption).toBe('1 merge request authored, 0 reviewed');
  });

  it('splits the total into authored and reviewed under the grid', () => {
    expect(personalityVisualisation(FIGURES.typical).caption).toBe('39 merge requests authored, 103 reviewed');
    expect(personalityVisualisation(FIGURES.one).caption).toBe('1 merge request authored, 1 reviewed');
  });

  it('groups large figures as the frame figures do', () => {
    const { visualisationLabel, caption } = personalityVisualisation(FIGURES.large);
    expect(visualisationLabel).toBe('A grid lit in proportion to 2,000,000 merge requests authored or reviewed');
    expect(caption).toBe('1,000,000 merge requests authored, 1,000,000 reviewed');
  });
});

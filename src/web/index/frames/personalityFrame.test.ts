import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { FIGURES } from './figureFixtures';
import { personalityBlocks } from './personalityFrame';

describe('the personality frame blocks', () => {
  it('light every merge request the reader authored or reviewed, and say so', () => {
    expect(personalityBlocks({ ...FIGURES.typical, capabilities: EVERY_CAPABILITY })).toEqual({
      value: 142,
      label: 'A grid lit in proportion to 142 merge requests authored or reviewed',
    });
  });
});

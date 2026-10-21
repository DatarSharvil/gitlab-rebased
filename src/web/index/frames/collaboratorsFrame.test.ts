import { describe, expect, it } from 'vitest';
import { collaboratorsFrameCopy } from './collaboratorsFrame';

describe('the collaborators frame copy', () => {
  it('names one collaborator in the singular', () => {
    expect(collaboratorsFrameCopy(1).unit).toBe('amazing developer');
  });

  it('names none, or many, in the plural', () => {
    expect(collaboratorsFrameCopy(0).unit).toBe('amazing developers');
    expect(collaboratorsFrameCopy(22).unit).toBe('amazing developers');
  });

  it('describes the visualisation with the figure grouped as the frame shows it', () => {
    expect(collaboratorsFrameCopy(1_000_000).visualisationLabel).toBe(
      'A grid lit in proportion to 1,000,000 developers you collaborated with',
    );
    expect(collaboratorsFrameCopy(1).visualisationLabel).toBe(
      'A grid lit in proportion to 1 developer you collaborated with',
    );
  });

  it('credits the teamwork behind the collaborators', () => {
    expect(collaboratorsFrameCopy(22).cheer).toBe('Through code reviews, commits, and teamwork! 🤝');
  });

  it('cheers no teamwork when there was nobody to collaborate with', () => {
    expect(collaboratorsFrameCopy(0).cheer).toBeNull();
  });
});

import { describe, expect, it } from 'vitest';
import { collaboratorsBlocks, collaboratorsFrameCopy } from './collaboratorsFrame';

describe('the collaborators frame copy', () => {
  it('names one collaborator in the singular', () => {
    expect(collaboratorsFrameCopy(1).unit).toBe('amazing developer');
  });

  it('names none, or many, in the plural', () => {
    expect(collaboratorsFrameCopy(0).unit).toBe('amazing developers');
    expect(collaboratorsFrameCopy(22).unit).toBe('amazing developers');
  });

  it('lights the blocks for the collaborators, labelled as the frame shows the figure', () => {
    expect(collaboratorsBlocks({ uniqueCollaborators: 1_000_000 })).toEqual({
      value: 1_000_000,
      label: 'A grid lit in proportion to 1,000,000 developers you collaborated with',
    });
    expect(collaboratorsBlocks({ uniqueCollaborators: 1 }).label).toBe(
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

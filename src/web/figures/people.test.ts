import { describe, expect, it } from 'vitest';
import { isCollaborator, isPerson } from './people';

describe('isPerson', () => {
  it('takes a username for somebody unless a rule below says otherwise', () => {
    expect(isPerson('ada')).toBe(true);
  });

  // The four rules this replaced, each of which was the whole answer somewhere. Keeping the widest
  // is what stops two figures on one site counting different populations.
  it.each([
    ['the per-project bot one island matched by pattern', 'project_7_bot'],
    ['a later bot of the same project, which the pattern also matches', 'project_7_bot2'],
    ['the instance bot three of them named', 'gitlab-bot'],
    ['the ghost account one of them named', 'ghost1'],
    ['the placeholder the CLI writes where an author was deleted', 'unknown'],
  ])('reads %s as nobody', (_rule, username) => {
    expect(isPerson(username)).toBe(false);
  });

  // A rule that matched everything would pass every claim above and count nobody at all.
  it.each(['project_bot', 'robotics', 'ghost-writer', 'unknown-pleasures'])(
    'reads %s as somebody, because a name a rule half matches is still a person',
    (username) => {
      expect(isPerson(username)).toBe(true);
    },
  );
});

describe('isCollaborator', () => {
  it('is anybody but the reader who is a person', () => {
    expect(isCollaborator('ada', 'reader')).toBe(true);
  });

  it('is not the reader, who every figure is counted for rather than counted in', () => {
    expect(isCollaborator('reader', 'reader')).toBe(false);
  });

  it('is nobody the person test rules out', () => {
    expect(isCollaborator('gitlab-bot', 'reader')).toBe(false);
  });
});

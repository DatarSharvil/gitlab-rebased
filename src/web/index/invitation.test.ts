import { afterEach, describe, expect, it } from 'vitest';
import { meet, pillOf, readerOf, useInvitation, useOwning } from './invitation';

describe('who reads a page', () => {
  it.each([
    ['nobody signed in', undefined],
    ['somebody else signed in', { username: 'bob' }],
  ])('is a visitor with %s', (_case, viewer) => {
    expect(readerOf('alice', viewer)).toBe('visitor');
  });

  it('is its owner when they are signed in, however they spell their name', () => {
    expect(readerOf('alice', { username: 'Alice' })).toBe('owner');
  });
});

describe('the pill a page draws', () => {
  it('is placed where it is drawn', () => {
    expect(pillOf({ href: '/' }, 'start')).toEqual({ placement: 'start', href: '/' });
  });

  it('is none where no one is invited', () => {
    expect(pillOf(undefined, 'start')).toBeUndefined();
  });
});

describe('the reader one island hands another', () => {
  afterEach(() => meet(undefined));

  it('invites no one and owns nothing until an island has asked who is reading, as on a fork where none does', () => {
    expect(useInvitation().value).toBeUndefined();
    expect(useOwning().value).toBe(false);
  });

  it('invites a visitor to the home page, reaching a reader that started reading before it was written', () => {
    const invitation = useInvitation();
    const owning = useOwning();

    meet('visitor');

    expect(invitation.value).toEqual({ href: '/' });
    expect(owning.value).toBe(false);
  });

  it('marks the page owned for its owner, and invites them nowhere', () => {
    const invitation = useInvitation();
    const owning = useOwning();

    meet('owner');

    expect(invitation.value).toBeUndefined();
    expect(owning.value).toBe(true);
  });
});

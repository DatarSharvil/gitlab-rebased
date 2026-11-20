import { afterEach, describe, expect, it } from 'vitest';
import { invitationFor, invite, pillOf, useInvitation } from './invitation';

describe('who a page invites to play their own', () => {
  it('invites a signed-out reader to the service home', () => {
    expect(invitationFor('alice', undefined)).toEqual({ href: '/' });
  });

  it('invites a signed-in reader whose page it is not', () => {
    expect(invitationFor('alice', { username: 'bob' })).toEqual({ href: '/' });
  });

  it('invites no one to their own page, however they spell their name', () => {
    expect(invitationFor('alice', { username: 'Alice' })).toBeUndefined();
  });
});

describe('the pill a level draws', () => {
  it('is Boot’s own, where a visitor arrives', () => {
    expect(pillOf({ href: '/' }, 'boot')).toEqual({ placement: 'boot', href: '/' });
  });

  it('is the smaller one on every level after it', () => {
    expect(pillOf({ href: '/' }, 'boardwalk')).toEqual({ placement: 'level', href: '/' });
  });

  it('is none where no one is invited', () => {
    expect(pillOf(undefined, 'boot')).toBeUndefined();
  });
});

describe('the invitation one island hands another', () => {
  afterEach(() => invite(undefined));

  it('is none until an island has asked who is reading, as on a fork where none does', () => {
    expect(useInvitation().value).toBeUndefined();
  });

  it('reaches a reader that started reading before it was written', () => {
    const read = useInvitation();

    invite({ href: '/' });

    expect(read.value).toEqual({ href: '/' });
  });
});

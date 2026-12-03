import { describe, expect, it } from 'vitest';
import { dayOf } from '../run/batching';
import { eventsUrl } from './contribution_fetch';

const urlFor = (username: string): string =>
  eventsUrl(
    { instanceUrl: 'https://gitlab.com', username, year: 2026, publicOnly: true },
    dayOf('2026-03-01T00:00:00Z'),
    dayOf('2026-04-01T00:00:00Z'),
  );

describe('eventsUrl', () => {
  // The Events API answers 404 to a username with a bare dot in it (gitlab.com, 2026-12-03).
  it.each([
    ['kartik.arora', 'kartik%2Earora'],
    ['a.b.c', 'a%2Eb%2Ec'],
    ['first-last_1', 'first-last_1'],
  ])('asks for the events of %s at /users/%s/events', (username, segment) => {
    expect(new URL(urlFor(username)).pathname).toBe(`/api/v4/users/${segment}/events`);
  });
});

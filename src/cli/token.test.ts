import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_ONLY_OPTION } from './config';
import { Logger } from './logger';
import { assertTokenOwner, tokenIsGranular, tokenOwnsSubject, verifyToken } from './token';

const reportOn = (username: string, publicOnly = false) => ({
  instanceUrl: 'https://gitlab.com',
  username,
  publicOnly,
});

describe('assertTokenOwner', () => {
  it('accepts a token belonging to the user being reported on', () => {
    expect(() => assertTokenOwner('alice', 'alice')).not.toThrow();
  });

  it('accepts a case difference, because GitLab usernames resolve case-insensitively', () => {
    expect(() => assertTokenOwner('Alice', 'alice')).not.toThrow();
    expect(() => assertTokenOwner('alice', 'ALICE')).not.toThrow();
  });

  it('rejects a token from a different account', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow();
  });

  it('names both accounts, so the user can tell which one is wrong', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(/alice-personal/);
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(/report is for alice/);
  });

  it('rejects a username that merely contains the target', () => {
    expect(() => assertTokenOwner('alice2', 'alice')).toThrow();
    expect(() => assertTokenOwner('alice', 'alice2')).toThrow();
  });

  // Whoever the token belongs to, there is a run to be had; the message has to say so, and has to
  // spell the flag the way commander built it, or it names an option the CLI rejects.
  it('offers the flag that reports on the target anyway', () => {
    expect(() => assertTokenOwner('alice-personal', 'alice')).toThrow(`--${PUBLIC_ONLY_OPTION}`);
  });
});

describe('tokenOwnsSubject', () => {
  it.each([
    ['alice', 'alice', true],
    ['Alice', 'alice', true],
    ['alice2', 'alice', false],
    ['alice', 'bob', false],
  ])('reads %s against %s as %s', (owner, subject, owns) => {
    expect(tokenOwnsSubject(owner, subject)).toBe(owns);
  });
});

function stubClient(options: { rest?: (url: string) => unknown } = {}) {
  const calls: string[] = [];
  const client = {
    async fetchRest<T>(url: string): Promise<T> {
      calls.push(url);
      if (url.endsWith('/api/v4/user')) {
        return { username: 'alice' } as T;
      }
      return (options.rest?.(url) ?? {}) as T;
    },
  };
  return { client, calls };
}

describe('tokenIsGranular', () => {
  const withSelf = (self: () => unknown) => stubClient({ rest: self }).client;

  it('reads the flag GitLab decides from', async () => {
    await expect(
      tokenIsGranular(
        withSelf(() => ({ granular: true })),
        'https://gitlab.com',
      ),
    ).resolves.toBe(true);
    await expect(
      tokenIsGranular(
        withSelf(() => ({ granular: false })),
        'https://gitlab.com',
      ),
    ).resolves.toBe(false);
  });

  it('treats an absent flag as a legacy token, because it predates granular tokens', async () => {
    await expect(
      tokenIsGranular(
        withSelf(() => ({})),
        'https://gitlab.com',
      ),
    ).resolves.toBe(false);
  });
});

describe('verifyToken', () => {
  const logger = new Logger();

  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('accepts a token belonging to the reported user', async () => {
    const { client } = stubClient();
    await expect(verifyToken(client, reportOn('alice'), logger)).resolves.toBe('alice');
  });

  it('rejects a token from a different account', async () => {
    const { client } = stubClient();
    await expect(verifyToken(client, reportOn('bob'), logger)).rejects.toThrow(/report is for bob/);
  });

  // The whole of what `--public-only` lifts: the run proceeds, and the capability record carries the cost.
  it('starts a run for a subject the token does not belong to, when the run is public-only', async () => {
    const { client } = stubClient();
    await expect(verifyToken(client, reportOn('bob', true), logger)).resolves.toBe('alice');
  });

  it('still refuses a token it cannot name an owner for, public-only or not', async () => {
    const client = {
      async fetchRest<T>(): Promise<T> {
        return {} as T;
      },
    };
    await expect(verifyToken(client, reportOn('bob', true), logger)).rejects.toThrow(/could not determine/);
  });

  // A fine-grained token is the one the documented setup tells the user to create.
  it('asks nothing about the token beyond who owns it, so a fine-grained token starts a run', async () => {
    const { client, calls } = stubClient({
      rest: () => {
        throw new Error('a fine-grained token is refused here');
      },
    });
    await expect(verifyToken(client, reportOn('alice'), logger)).resolves.toBe('alice');
    expect(calls).toEqual(['https://gitlab.com/api/v4/user']);
  });

  it('reports an unusable token without naming a scope only one token class has', async () => {
    const client = {
      async fetchRest<T>(): Promise<T> {
        throw new Error('401 Unauthorized');
      },
    };
    const attempt = verifyToken(client, reportOn('alice'), logger);
    await expect(attempt).rejects.toThrow(/expired, revoked, or issued by a different instance/);
    await expect(attempt).rejects.not.toThrow(/read_api/);
  });

  it('reports a response it cannot read an owner out of', async () => {
    const client = {
      async fetchRest<T>(): Promise<T> {
        return {} as T;
      },
    };
    await expect(verifyToken(client, reportOn('alice'), logger)).rejects.toThrow(/could not determine/);
  });
});

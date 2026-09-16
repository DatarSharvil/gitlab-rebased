import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TokenAuth } from './client';
import { PUBLIC_ONLY_OPTION } from './config';
import { ConsoleLogger } from './logger';
import { ApiRequestError } from './request_failure';
import {
  type Answer,
  describing,
  MAY_NOT_READ_ITSELF,
  NOT_A_PERSONAL_ACCESS_TOKEN,
  NOT_AN_OAUTH_TOKEN,
  OAUTH_TOKEN_INFO,
  refusing,
} from './testing/token_endpoints';
import {
  assertTokenOwner,
  grantsAreFiltered,
  readTokenClass,
  type TokenClass,
  tokenOwnsSubject,
  verifyToken,
} from './token';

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

describe('readTokenClass', () => {
  const SELF = { url: 'https://gitlab.com/api/v4/personal_access_tokens/self', auth: 'private-token' };
  const TOKEN_INFO = { url: 'https://gitlab.com/oauth/token/info', auth: 'bearer' };

  // What the client hands its caller: a status sits one cause down, which is where a reader of one looks.
  const asTheClientThrows = (error: ApiRequestError): Error =>
    new Error('Failed to fetch REST after 1 attempts', { cause: error });

  const wrongClass = refusing(asTheClientThrows(NOT_A_PERSONAL_ACCESS_TOKEN));
  const mayNotReadItself = refusing(asTheClientThrows(MAY_NOT_READ_ITSELF));
  const noSuchToken = refusing(asTheClientThrows(NOT_AN_OAUTH_TOKEN));

  const instanceWhere = (self: Answer, tokenInfo: Answer = noSuchToken) => {
    const asked: { url: string; auth: TokenAuth }[] = [];
    const client = {
      fetchRest<T>(url: string, auth: TokenAuth = 'private-token'): Promise<T> {
        asked.push({ url, auth });
        return (url.endsWith('/oauth/token/info') ? tokenInfo() : self()) as Promise<T>;
      },
    };

    return { client, asked };
  };

  const classOf = (self: Answer, tokenInfo?: Answer): Promise<TokenClass> =>
    readTokenClass(instanceWhere(self, tokenInfo).client, 'https://gitlab.com');

  it.each([
    ['the flag a granular token is reported by', describing({ granular: true }), 'granular'],
    ['a token every legacy scope reaches this endpoint with', describing({ granular: false }), 'legacy'],
    // The flag arrived in 18.11, which is after granular tokens existed to report.
    ['a token entity predating the flag', describing({ id: 1 }), 'legacy'],
  ] satisfies [string, Answer, TokenClass][])('reads %s as %s', async (_case, self, expected) => {
    await expect(classOf(self)).resolves.toBe(expected);
  });

  it('asks Doorkeeper nothing about a token the personal access token endpoint described', async () => {
    const { client, asked } = instanceWhere(describing({ granular: false }));
    await readTokenClass(client, 'https://gitlab.com');

    expect(asked).toEqual([SELF]);
  });

  // The whole of the defect: this refusal is a granular token's and an OAuth token's alike.
  it('reads a token Doorkeeper describes as an OAuth one, not as a token that may not read itself', async () => {
    const { client, asked } = instanceWhere(wrongClass, describing(OAUTH_TOKEN_INFO));

    await expect(readTokenClass(client, 'https://gitlab.com')).resolves.toBe('oauth');
    // Doorkeeper reads a bearer header and nothing else, so a PRIVATE-TOKEN request would answer for no token.
    expect(asked).toEqual([SELF, TOKEN_INFO]);
  });

  it.each([
    ['a granular token that may not read itself', mayNotReadItself, noSuchToken],
    // Whatever else serves that path, a 200 without an owner in it is not Doorkeeper answering.
    ['a token described by a 200 naming no owner', wrongClass, describing({})],
  ] satisfies [string, Answer, Answer][])('leaves the class of %s undetermined', async (_case, self, tokenInfo) => {
    await expect(classOf(self, tokenInfo)).resolves.toBe('undetermined');
  });

  // An instance that could not answer has said nothing about the token, and a class read off silence is a guess.
  describe.each([500, 404])('when an endpoint answers neither the token nor a refusal, but a %i', (status) => {
    const failed = asTheClientThrows(new ApiRequestError(`Failed to fetch REST API: ${status}`, { status }));

    // Each with the other endpoint answering: a run reading past the failure comes back with a class instead.
    it('throws where the personal access token endpoint failed', async () => {
      await expect(classOf(refusing(failed), describing(OAUTH_TOKEN_INFO))).rejects.toBe(failed);
    });

    it('throws where Doorkeeper failed', async () => {
      await expect(classOf(wrongClass, refusing(failed))).rejects.toBe(failed);
    });
  });
});

describe('grantsAreFiltered', () => {
  it.each([
    ['legacy', false],
    ['oauth', false],
    ['granular', true],
    ['undetermined', true],
  ] satisfies [TokenClass, boolean][])('reads a %s token as filtered: %s', (tokenClass, filtered) => {
    expect(grantsAreFiltered(tokenClass)).toBe(filtered);
  });
});

describe('verifyToken', () => {
  const logger = new ConsoleLogger();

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

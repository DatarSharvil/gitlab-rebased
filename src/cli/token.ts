import { z } from 'zod';
import { type GitLabApiClient, responseStatus } from './client';
import { type ETLConfig, PUBLIC_ONLY_OPTION } from './config';
import type { Logger } from './logger';

type TokenApiClient = Pick<GitLabApiClient, 'fetchRest'>;

type VerifiedRun = Pick<ETLConfig, 'instanceUrl' | 'username' | 'publicOnly'>;

const currentUserSchema = z.object({
  username: z.string(),
});

const tokenMetadataSchema = z.object({
  granular: z.boolean().optional(),
});

const oauthTokenSchema = z.object({
  resource_owner_id: z.number(),
});

/** `undetermined` is not a class of token: it is what is left when no endpoint would describe the one in hand. */
export type TokenClass = 'legacy' | 'granular' | 'oauth' | 'undetermined';

// GitLab usernames resolve case-insensitively.
export const tokenOwnsSubject = (tokenOwner: string, subject: string): boolean =>
  tokenOwner.toLowerCase() === subject.toLowerCase();

export function assertTokenOwner(tokenOwner: string, target: string): void {
  if (tokenOwnsSubject(tokenOwner, target)) {
    return;
  }

  throw new Error(
    `This token belongs to ${tokenOwner}, but the report is for ${target}. ` +
      `A token from a different account cannot see ${target}'s private work, so the result would ` +
      `be missing most of it. Create the token on ${target}'s own account, report on ${tokenOwner}, ` +
      `or pass --${PUBLIC_ONLY_OPTION} for a report built from ${target}'s public work alone.`,
  );
}

/** Only a granular scope narrows what the schema answers; an undetermined class is charged for one anyway. */
export const grantsAreFiltered = (tokenClass: TokenClass): boolean => tokenClass !== 'legacy' && tokenClass !== 'oauth';

/** A token this endpoint is not for, or one it may not describe: either way it is answering about the token. */
const DECLINED = new Set([400, 401, 403]);

const declined = (error: unknown): boolean => {
  const status = responseStatus(error);
  return status !== undefined && DECLINED.has(status);
};

export async function readTokenClass(client: TokenApiClient, instanceUrl: string): Promise<TokenClass> {
  try {
    const self = await client.fetchRest<unknown>(`${instanceUrl}/api/v4/personal_access_tokens/self`);
    // Absent before 18.11, which is before granular tokens existed to report.
    return tokenMetadataSchema.safeParse(self).data?.granular === true ? 'granular' : 'legacy';
  } catch (error) {
    // Declining to describe this token is what sends the run on to Doorkeeper; failing to answer is not.
    if (!declined(error)) {
      throw error;
    }
  }

  try {
    const info = await client.fetchRest<unknown>(`${instanceUrl}/oauth/token/info`, 'bearer');
    // A 200 from whatever else serves this path is not Doorkeeper: the owner it names is what makes it one.
    return oauthTokenSchema.safeParse(info).success ? 'oauth' : 'undetermined';
  } catch (error) {
    // Held to what the first endpoint is held to: an instance that failed to answer has said nothing either.
    if (!declined(error)) {
      throw error;
    }
    return 'undetermined';
  }
}

/** What a token may read is not asserted here: the run capability record measures that and reports it. */
export async function verifyToken(client: TokenApiClient, run: VerifiedRun, logger: Logger): Promise<string> {
  const { instanceUrl } = run;
  let response: unknown;
  try {
    response = await client.fetchRest<unknown>(`${instanceUrl}/api/v4/user`);
  } catch (error) {
    // Every live token of either class answers this, so naming a scope would name the wrong cause.
    throw new Error(
      `Could not authenticate with ${instanceUrl}. The token may be expired, revoked, or issued by a different instance.`,
      { cause: error },
    );
  }

  const parsed = currentUserSchema.safeParse(response);
  if (!parsed.success) {
    throw new Error(`Unexpected response from ${instanceUrl}/api/v4/user; could not determine the token's owner.`);
  }
  const { username } = parsed.data;
  // A public-only run reaches no private work whoever owns the token, so ownership costs it nothing.
  if (!run.publicOnly) {
    assertTokenOwner(username, run.username);
  }
  logger.success(`Token verified: authenticated as ${username}`);
  return username;
}

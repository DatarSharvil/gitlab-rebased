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

export async function tokenIsGranular(client: TokenApiClient, instanceUrl: string): Promise<boolean> {
  try {
    const response = await client.fetchRest<unknown>(`${instanceUrl}/api/v4/personal_access_tokens/self`);
    // Absent before 18.11, which is before granular tokens existed to report.
    return tokenMetadataSchema.safeParse(response).data?.granular ?? false;
  } catch (error) {
    // This endpoint admits every legacy scope, so its only 403 is a granular token lacking PAT read.
    if (responseStatus(error) === 403) {
      return true;
    }
    throw error;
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

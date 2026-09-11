import { z } from 'zod';
import { type GitLabApiClient, responseStatus } from './client';
import type { Logger } from './logger';

type TokenApiClient = Pick<GitLabApiClient, 'fetchRest'>;

const currentUserSchema = z.object({
  username: z.string(),
});

const tokenMetadataSchema = z.object({
  granular: z.boolean().optional(),
});

/**
 * A token from another account cannot see the target user's private work, so the run would
 * succeed and quietly omit most of it. Failing here is the only signal the user gets.
 */
export function assertTokenOwner(tokenOwner: string, target: string): void {
  if (tokenOwner.toLowerCase() === target.toLowerCase()) {
    return;
  }

  throw new Error(
    `This token belongs to ${tokenOwner}, but the report is for ${target}. ` +
      `A token from a different account cannot see ${target}'s private work, so the result would ` +
      `be missing most of it. Create the token on ${target}'s own account, or report on ${tokenOwner}.`,
  );
}

/**
 * Which GraphQL types a token may read is decided from `granular` and nothing else, so this is
 * the same operand GitLab itself uses rather than a proxy for it.
 *
 * `/personal_access_tokens/self` admits every scope a legacy token can carry
 * (`allow_access_with_scope(Gitlab::Auth.all_available_scopes)`), so the only 403 it raises is
 * the one a granular token gets for lacking `Personal Access Token: Read` — the refusal answers
 * the question it refused. Anything else has learned nothing and throws: guessing withholds
 * every diff statistic over one timeout, and guessing the other way sends a query that fails the
 * whole run.
 */
export async function tokenIsGranular(client: TokenApiClient, instanceUrl: string): Promise<boolean> {
  try {
    const response = await client.fetchRest<unknown>(`${instanceUrl}/api/v4/personal_access_tokens/self`);
    // Absent before 18.11, which is before granular tokens existed to report.
    return tokenMetadataSchema.safeParse(response).data?.granular ?? false;
  } catch (error) {
    if (responseStatus(error) === 403) {
      return true;
    }
    throw error;
  }
}

/**
 * Fails before any data is fetched if the token is unusable or belongs to the wrong account.
 * What a token may *read* is not asserted here: the run capability record measures that, and
 * reports what it could not collect rather than refusing to start.
 */
export async function verifyToken(
  client: TokenApiClient,
  instanceUrl: string,
  target: string,
  logger: Logger,
): Promise<string> {
  let response: unknown;
  try {
    response = await client.fetchRest<unknown>(`${instanceUrl}/api/v4/user`);
  } catch (error) {
    // Every live token of either class answers this endpoint, so naming a scope here would name
    // the wrong cause for one of them.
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
  assertTokenOwner(username, target);
  logger.success(`Token verified: authenticated as ${username}`);
  return username;
}

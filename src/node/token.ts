import { z } from 'zod';
import type { GitLabApiClient } from './client';
import type { Logger } from './logger';

const currentUserSchema = z.object({
  username: z.string(),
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

/** Fails before any data is fetched if the token is unusable or belongs to the wrong account. */
export async function verifyToken(
  client: GitLabApiClient,
  instanceUrl: string,
  target: string,
  logger: Logger,
): Promise<string> {
  let response: unknown;
  try {
    response = await client.fetchRest<unknown>(`${instanceUrl}/api/v4/user`);
  } catch (error) {
    throw new Error(
      `Could not authenticate with ${instanceUrl}. The token may be expired, revoked, or missing the read_api scope.`,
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

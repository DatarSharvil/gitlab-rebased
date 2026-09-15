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
  assertTokenOwner(username, target);
  logger.success(`Token verified: authenticated as ${username}`);
  return username;
}

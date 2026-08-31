import { z } from 'zod';
import { type GitLabApiClient, responseStatus } from './client';
import type { Logger } from './logger';

type TokenApiClient = Pick<GitLabApiClient, 'fetchRest' | 'fetchGql'>;

const currentUserSchema = z.object({
  username: z.string(),
});

const tokenMetadataSchema = z.object({
  granular: z.boolean().optional(),
});

const accessLevelProbeSchema = z.object({
  user: z
    .object({
      projectMemberships: z.object({
        nodes: z.array(
          z.object({
            accessLevel: z.object({ stringValue: z.string().nullable() }).nullable(),
          }),
        ),
      }),
    })
    .nullable(),
});

/**
 * Unpaginated deliberately: GitLab filters unauthorized nodes after paginating, so narrowing this
 * to `first: 1` returns an empty page for a token that in fact has memberships it cannot read.
 */
const ACCESS_LEVEL_PROBE = `
  query($username: String!) {
    user(username: $username) {
      projectMemberships {
        nodes {
          accessLevel {
            stringValue
          }
        }
      }
    }
  }
`;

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

type AccessLevelProbeNode = { accessLevel: { stringValue: string | null } | null };

/** No memberships means nothing to classify, so an empty list cannot break the run. */
export function accessLevelsAreReadable(nodes: readonly AccessLevelProbeNode[]): boolean {
  return nodes.every((node) => node.accessLevel?.stringValue != null);
}

export function unreadableAccessLevelMessage(granular: boolean | undefined): string {
  if (granular === true) {
    return (
      'This is a fine-grained personal access token, and GitLab Rebased cannot use one: GitLab does ' +
      'not expose project access levels to fine-grained tokens, so the run would fail before it ' +
      'fetched anything. Create a new token with the "Legacy token" option and the read_api scope.'
    );
  }

  return (
    'This token cannot read project access levels, which GitLab Rebased needs before it can fetch ' +
    'anything. Check that it has the read_api scope and has not expired.'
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

/** Only ever called to name the cause of a probe that has already failed. */
async function isFineGrained(client: TokenApiClient, instanceUrl: string): Promise<boolean | undefined> {
  try {
    return await tokenIsGranular(client, instanceUrl);
  } catch {
    return undefined;
  }
}

async function assertAccessLevelsReadable(client: TokenApiClient, instanceUrl: string, target: string): Promise<void> {
  let response: unknown;
  try {
    response = await client.fetchGql<unknown>(ACCESS_LEVEL_PROBE, { username: target });
  } catch {
    return;
  }

  const parsed = accessLevelProbeSchema.safeParse(response);
  if (!parsed.success || parsed.data.user === null) {
    return;
  }

  if (!accessLevelsAreReadable(parsed.data.user.projectMemberships.nodes)) {
    throw new Error(unreadableAccessLevelMessage(await isFineGrained(client, instanceUrl)));
  }
}

/**
 * Fails before any data is fetched if the token is unusable, belongs to the wrong account, or
 * cannot read the fields the first processor needs.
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
  await assertAccessLevelsReadable(client, instanceUrl, target);
  logger.success(`Token verified: authenticated as ${username}`);
  return username;
}

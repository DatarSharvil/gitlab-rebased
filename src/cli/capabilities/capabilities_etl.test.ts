import { analyzeDocument } from 'graphql-request';
import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY, NO_CAPABILITY, type RunCapabilities, runCapabilitiesSchema } from '~/shared/capabilities';
import { GitLabApiClient, type GitLabTransport } from '../client';
import type { ETLConfig } from '../config';
import { issueAssignedQuery, issueAuthoredQuery } from '../issues/issue_fetch';
import { mergeRequestsQuery } from '../merge_request/merge_request_fetch';
import { MERGE_REQUEST_VARIANTS } from '../merge_request/merge_request_variants';
import { query as projectIssueEpicQuery } from '../network_graph/queries/project_issue_epic';
import { ApiRequestError } from '../request_failure';
import { permissiveDependencies, withoutRetryBackoff } from '../testing/etl_harness';
import {
  type Answer,
  describing,
  MAY_NOT_READ_ITSELF,
  NOT_A_PERSONAL_ACCESS_TOKEN,
  NOT_AN_OAUTH_TOKEN,
  OAUTH_TOKEN_INFO,
  refusing,
} from '../testing/token_endpoints';
import { CapabilityETLProcessor, fieldIsAbsent } from './capabilities_etl';
import {
  groupEpicProbe,
  issueBlockingProbe,
  issueEpicProbe,
  issueLinkedWorkItemsProbe,
  issueWeightProbe,
} from './capabilities_fetch';

// What salsa.debian, gnome, kde and freedesktop all return for an enterprise field: 200, no `data`,
// the type and field in `extensions`.
const undefinedFieldError = (typeName: string, fieldName: string): ApiRequestError =>
  new ApiRequestError(
    `Field '${fieldName}' doesn't exist on type '${typeName}' [undefinedField ${typeName}.${fieldName}]`,
    {
      status: 200,
      graphQLErrors: [
        {
          message: `Field '${fieldName}' doesn't exist on type '${typeName}'`,
          extensions: { code: 'undefinedField', typeName, fieldName },
        },
      ],
    },
  );

// Keyed off the document sent, not the probe's own table, so a probe naming a different field fails here.
const ENTERPRISE_FIELDS = [
  { marker: 'weight', typeName: 'Issue', fieldName: 'weight' },
  { marker: 'blockedByIssues', typeName: 'Issue', fieldName: 'blockedByIssues' },
  { marker: 'group(fullPath: "")', typeName: 'Group', fieldName: 'epic' },
  { marker: 'epic {', typeName: 'Issue', fieldName: 'epic' },
];

const communityEdition: GitLabTransport['gql'] = <T>(document: string): Promise<T> => {
  const absent = ENTERPRISE_FIELDS.find((field) => document.includes(field.marker));
  return absent ? Promise.reject(undefinedFieldError(absent.typeName, absent.fieldName)) : Promise.resolve({} as T);
};

const enterpriseEdition: GitLabTransport['gql'] = <T>(): Promise<T> => Promise.resolve({} as T);

const tokenDescribedBy =
  (self: Answer, tokenInfo: Answer = refusing(NOT_AN_OAUTH_TOKEN)): GitLabTransport['rest'] =>
  <T>(url: string): Promise<T> =>
    (url.endsWith('/oauth/token/info') ? tokenInfo() : self()) as Promise<T>;

/** What `/personal_access_tokens/self` answers for a legacy token, which every scope may read. */
const legacyToken = tokenDescribedBy(describing({ granular: false }));

const grantedToken = tokenDescribedBy(describing({ granular: true }));

const oauthToken = tokenDescribedBy(refusing(NOT_A_PERSONAL_ACCESS_TOKEN), describing(OAUTH_TOKEN_INFO));

const undescribedToken = tokenDescribedBy(refusing(MAY_NOT_READ_ITSELF));

const runProbes = async (
  gql: GitLabTransport['gql'],
  rest: GitLabTransport['rest'] = legacyToken,
  overrides: Partial<ETLConfig> = {},
): Promise<{ capabilities: RunCapabilities; processor: CapabilityETLProcessor }> => {
  const dependencies = permissiveDependencies(overrides);
  const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', dependencies.logger, {
    gql,
    rest,
  });
  const processor = new CapabilityETLProcessor({ ...dependencies, client });

  return { capabilities: await processor.process(undefined), processor };
};

const probeAgainst = async (
  gql: GitLabTransport['gql'],
  rest: GitLabTransport['rest'] = legacyToken,
  overrides: Partial<ETLConfig> = {},
): Promise<RunCapabilities> => (await runProbes(gql, rest, overrides)).capabilities;

describe('asking the instance what it can answer', () => {
  it('reports every capability on an instance that answers every field', async () => {
    expect(await probeAgainst(enterpriseEdition)).toEqual(EVERY_CAPABILITY);
  });

  // Diff statistics survive: the edition withholds enterprise fields, the token still reads line counts.
  it('reports no enterprise capability on an instance that rejects the enterprise fields', async () => {
    expect(await probeAgainst(communityEdition)).toEqual({ ...NO_CAPABILITY, diffStats: true, privateWork: true });
  });

  // Private work survives both: what a run gathers of it is what it was told to, not what it may read.
  it('reports nothing the instance or the token can answer for, for a fine-grained token on a community edition instance', async () => {
    expect(await probeAgainst(communityEdition, grantedToken)).toEqual({ ...NO_CAPABILITY, privateWork: true });
  });

  it('needs both the issue and the group half before it claims epics', async () => {
    const withoutGroupEpic: GitLabTransport['gql'] = <T>(document: string): Promise<T> =>
      document.includes('group(fullPath: "")')
        ? Promise.reject(undefinedFieldError('Group', 'epic'))
        : Promise.resolve({} as T);

    // An instance with no epics has no assigned ones either, whatever the token can read.
    expect(await probeAgainst(withoutGroupEpic)).toEqual({
      ...EVERY_CAPABILITY,
      epics: false,
      assignedEpics: false,
    });
  });

  it('costs one request per field, because the validator caps its error list at five', async () => {
    const documents: string[] = [];
    await probeAgainst(<T>(document: string): Promise<T> => {
      documents.push(document);
      return Promise.resolve({} as T);
    });

    expect(documents).toHaveLength(5);
    expect(documents.every((document) => analyzeDocument(document).operationName !== undefined)).toBe(true);
  });

  it('writes what it found to run_capabilities.json', () => {
    expect(runCapabilitiesSchema.safeParse(EVERY_CAPABILITY).success).toBe(true);
    // `.strict()`, so a field nobody declared cannot ride out to a published site.
    expect(runCapabilitiesSchema.safeParse({ ...EVERY_CAPABILITY, epicColour: 'red' }).success).toBe(false);
  });
});

// `DiffStats` has no `authorize_granular_token`, so this asks about the token rather than the instance.
describe('asking the token what it may read', () => {
  // Two causes, one token: line counts are denied, and so is every work item an assigned epic is reached as.
  const FILTERED: RunCapabilities = { ...EVERY_CAPABILITY, diffStats: false, assignedEpics: false };

  it.each([
    ['a legacy token', legacyToken, EVERY_CAPABILITY],
    ['a fine-grained token', grantedToken, FILTERED],
    // An OAuth token holds a legacy scope, so nothing a granular scope filters is filtered for it.
    ['an OAuth token', oauthToken, EVERY_CAPABILITY],
    ['a token neither endpoint describes', undescribedToken, FILTERED],
  ] satisfies [string, GitLabTransport['rest'], RunCapabilities][])(
    'reports what %s collects',
    async (_case, rest, expected) => {
      expect(await probeAgainst(enterpriseEdition, rest)).toEqual(expected);
    },
  );

  // The field arrived in 18.11, so an instance omitting it has no fine-grained tokens to report.
  it('keeps them on an instance whose token entity predates the field', async () => {
    expect(await probeAgainst(enterpriseEdition, tokenDescribedBy(describing({ id: 1 })))).toEqual(EVERY_CAPABILITY);
  });

  // Guessing unfiltered fails the run; guessing filtered drops the statistics of a token that had them.
  it.each([500, 404])('throws rather than reading a class off a %i', async (status) => {
    const failing = tokenDescribedBy(refusing(new ApiRequestError(`Failed to fetch REST API: ${status}`, { status })));

    await withoutRetryBackoff(() =>
      expect(probeAgainst(enterpriseEdition, failing)).rejects.toThrow('Failed to process run_capabilities'),
    );
  });
});

// The only capability no probe answers: nothing the instance or the token says can settle it.
describe('asking the run what it was told to gather', () => {
  it('reports no private work for a run told to gather what is public', async () => {
    expect(await probeAgainst(enterpriseEdition, legacyToken, { publicOnly: true })).toEqual({
      ...EVERY_CAPABILITY,
      privateWork: false,
    });
  });

  it('leaves what the instance and the token can answer alone', async () => {
    expect(await probeAgainst(communityEdition, grantedToken, { publicOnly: true })).toEqual(NO_CAPABILITY);
  });

  it('costs no request, so a public-only run asks for what any run asks for', async () => {
    const asked = async (publicOnly: boolean): Promise<string[]> => {
      const documents: string[] = [];
      await probeAgainst(
        <T>(document: string): Promise<T> => {
          documents.push(document);
          return Promise.resolve({} as T);
        },
        legacyToken,
        { publicOnly },
      );
      return documents;
    };

    expect(await asked(true)).toEqual(await asked(false));
  });
});

describe('a probe that could not reach the instance', () => {
  const rejectsWith = (error: unknown): Promise<RunCapabilities> =>
    probeAgainst(<T>(): Promise<T> => Promise.reject(error));

  // Answering `false` would drop every epic over one bad request, and the run would succeed saying so.
  it('throws rather than reporting the field absent, on an expired token', async () => {
    await expect(rejectsWith(new ApiRequestError('Invalid token', { status: 401 }))).rejects.toThrow(
      'Failed to process run_capabilities',
    );
  });

  // Reading "no code" as "field absent" would turn every EE instance into a CE one.
  it('throws rather than reporting the field absent, on a GraphQL error carrying no code', async () => {
    await expect(
      rejectsWith(
        new ApiRequestError('You must provide at least one filter argument for this query', {
          status: 200,
          graphQLErrors: [{ message: 'You must provide at least one filter argument for this query', extensions: {} }],
        }),
      ),
    ).rejects.toThrow('Failed to process run_capabilities');
  });

  it('throws rather than reporting the field absent, on a server error carrying no extensions', async () => {
    await withoutRetryBackoff(() =>
      expect(
        rejectsWith(
          new ApiRequestError('GraphQL Error (Code: 500)', {
            status: 500,
            graphQLErrors: [{ message: 'Internal server error', extensions: {} }],
          }),
        ),
      ).rejects.toThrow('Failed to process run_capabilities'),
    );
  });
});

describe('reading the validator rejection', () => {
  const wrapped = (error: unknown) =>
    new Error('Failed to fetch GQL (ProbeIssueWeight) after 1 attempts', { cause: error });
  const weight = { document: issueWeightProbe, typeName: 'Issue', fieldName: 'weight' };

  it('finds the rejection one cause down, where a non-retryable failure leaves it', () => {
    expect(fieldIsAbsent(wrapped(undefinedFieldError('Issue', 'weight')), weight)).toBe(true);
  });

  it('does not answer for one field from another field being absent', () => {
    expect(fieldIsAbsent(wrapped(undefinedFieldError('Issue', 'blockedByIssues')), weight)).toBe(false);
    expect(fieldIsAbsent(wrapped(undefinedFieldError('Group', 'weight')), weight)).toBe(false);
  });

  it('does not read a rejection that carries no structured cause', () => {
    expect(fieldIsAbsent(new Error("Field 'weight' doesn't exist on type 'Issue'"), weight)).toBe(false);
  });
});

describe('emitting the query the instance can answer', () => {
  const ENTERPRISE_SELECTIONS = ['weight', 'epic', 'blockedByIssues'];

  const builders: [string, (capabilities: RunCapabilities) => string][] = [
    ['issueAuthoredQuery', issueAuthoredQuery],
    ['issueAssignedQuery', issueAssignedQuery],
    ['projectIssueEpicQuery', projectIssueEpicQuery],
  ];

  it.each(builders)('%s keeps the enterprise fields when the instance has them', (_name, build) => {
    const document = build(EVERY_CAPABILITY);
    const present = ENTERPRISE_SELECTIONS.filter((field) => document.includes(field));

    expect(present.length).toBeGreaterThan(0);
  });

  it.each(builders)('%s asks for nothing the community edition rejects', (_name, build) => {
    const document = build(NO_CAPABILITY);

    expect(ENTERPRISE_SELECTIONS.filter((field) => document.includes(field))).toEqual([]);
  });

  it.each(builders)('%s is still a document the community edition accepts', async (_name, build) => {
    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', permissiveDependencies().logger, {
      gql: communityEdition,
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    await expect(client.fetchGql(build(NO_CAPABILITY), {})).resolves.toEqual({});
  });

  // `diffStats` is `[DiffStats!]`: a token refused the element fails the page, not the field, so it is not asked.
  it.each(MERGE_REQUEST_VARIANTS)(
    'the $mrType merge request query asks for diffStats only when the run can read them',
    (variant) => {
      const withoutDiffStats = mergeRequestsQuery(variant, { ...EVERY_CAPABILITY, diffStats: false });

      expect(mergeRequestsQuery(variant, EVERY_CAPABILITY)).toContain('diffStats');
      expect(withoutDiffStats).not.toContain('diffStats');
    },
  );

  it('drops hasEpic and hasParent, which nothing read and which cost two of the five errors', () => {
    for (const capabilities of [EVERY_CAPABILITY, NO_CAPABILITY]) {
      expect(projectIssueEpicQuery(capabilities)).not.toContain('hasEpic');
      expect(projectIssueEpicQuery(capabilities)).not.toContain('hasParent');
    }
  });
});

describe('the probe documents themselves', () => {
  // The linked work item probe is not among them: the field is CE, so it answers about the token.
  const enterpriseProbes = [issueWeightProbe, issueEpicProbe, issueBlockingProbe, groupEpicProbe];

  it('name one enterprise field each, so a five-error cap can never truncate the answer', () => {
    for (const document of enterpriseProbes) {
      const named = ENTERPRISE_FIELDS.filter((field) => document.includes(field.marker));
      expect(named).toHaveLength(1);
    }
  });

  it('fetch nothing on an instance that has the field', () => {
    for (const document of [issueWeightProbe, issueEpicProbe, issueBlockingProbe, issueLinkedWorkItemsProbe]) {
      expect(document).toContain('first: 0');
    }
    // No group has the empty path, so the epic selection never resolves.
    expect(groupEpicProbe).toContain('group(fullPath: "")');
  });
});

// Not in `RunCapabilities`: it decides what the graph's edges cost, not whether they are drawn.
describe('whether one request can carry a hundred issues\u2019 links', () => {
  const withoutLinkedWorkItems: GitLabTransport['gql'] = <T>(document: string): Promise<T> =>
    document.includes('linkedWorkItems')
      ? Promise.reject(undefinedFieldError('Issue', 'linkedWorkItems'))
      : Promise.resolve({} as T);

  const batchedFor = async (
    gql: GitLabTransport['gql'],
    rest: GitLabTransport['rest'] = legacyToken,
  ): Promise<boolean> => (await runProbes(gql, rest)).processor.batchedIssueLinks;

  it('it can, for a legacy token on an instance carrying the field', async () => {
    await expect(batchedFor(enterpriseEdition)).resolves.toBe(true);
  });

  // Every node comes back `null`, no error, every edge gone; `network_graph/queries/linked_issues.ts` says why.
  it('it cannot, for a fine-grained token, however much the instance carries', async () => {
    await expect(batchedFor(enterpriseEdition, grantedToken)).resolves.toBe(false);
  });

  // An Experiment since 17.8: an older instance rejects the whole query, losing every edge.
  it('it cannot, on an instance that predates the field', async () => {
    await expect(batchedFor(withoutLinkedWorkItems)).resolves.toBe(false);
  });

  // Read early it would answer for a token nothing has probed, and `false` spends a request per issue.
  it('is not answerable before the probes have run', () => {
    expect(() => new CapabilityETLProcessor(permissiveDependencies()).batchedIssueLinks).toThrow(
      'has not probed what its token and instance can answer',
    );
  });
});

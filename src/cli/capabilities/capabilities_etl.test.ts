import { analyzeDocument } from 'graphql-request';
import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY, NO_CAPABILITY, type RunCapabilities, runCapabilitiesSchema } from '~/shared/capabilities';
import { GitLabApiClient, type GitLabTransport } from '../client';
import { issueAssignedQuery, issueAuthoredQuery } from '../issues/issue_fetch';
import { mergeRequestsQuery } from '../merge_request/merge_request_fetch';
import { MERGE_REQUEST_VARIANTS } from '../merge_request/merge_request_variants';
import { query as projectIssueEpicQuery } from '../network_graph/queries/project_issue_epic';
import { ApiRequestError } from '../request_failure';
import { permissiveDependencies, withoutRetryBackoff } from '../testing/etl_harness';
import { CapabilityETLProcessor, fieldIsAbsent } from './capabilities_etl';
import {
  groupEpicProbe,
  issueBlockingProbe,
  issueEpicProbe,
  issueLinkedWorkItemsProbe,
  issueWeightProbe,
} from './capabilities_fetch';

/**
 * What salsa.debian.org, gitlab.gnome.org, invent.kde.org and gitlab.freedesktop.org all
 * return for an enterprise field: HTTP 200, no `data`, and the type and field in `extensions`
 * rather than only in the prose.
 */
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

// Keyed off the document the caller actually sends, not off the probe's own table, so a probe
// that names a different field than it claims gets the wrong answer and the assertion fails.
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

/** What `/personal_access_tokens/self` answers for a legacy token, which every scope may read. */
const legacyToken: GitLabTransport['rest'] = <T>(): Promise<T> => Promise.resolve({ granular: false } as T);

const grantedToken: GitLabTransport['rest'] = <T>(): Promise<T> => Promise.resolve({ granular: true } as T);

const runProbes = async (
  gql: GitLabTransport['gql'],
  rest: GitLabTransport['rest'] = legacyToken,
): Promise<{ capabilities: RunCapabilities; processor: CapabilityETLProcessor }> => {
  const dependencies = permissiveDependencies();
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
): Promise<RunCapabilities> => (await runProbes(gql, rest)).capabilities;

describe('asking the instance what it can answer', () => {
  it('reports every capability on an instance that answers every field', async () => {
    expect(await probeAgainst(enterpriseEdition)).toEqual(EVERY_CAPABILITY);
  });

  // Diff statistics survive here: the community edition withholds the enterprise fields, and a
  // legacy token still reads the type that carries line counts. The two causes are independent.
  it('reports no enterprise capability on an instance that rejects the enterprise fields', async () => {
    expect(await probeAgainst(communityEdition)).toEqual({ ...NO_CAPABILITY, diffStats: true });
  });

  it('reports nothing at all for a fine-grained token on a community edition instance', async () => {
    expect(await probeAgainst(communityEdition, grantedToken)).toEqual(NO_CAPABILITY);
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

/**
 * `DiffStats` carries no `authorize_granular_token` directive, so the question is about the token
 * rather than the instance — the first capability two colleagues on one instance can disagree on.
 */
describe('asking the token what it may read', () => {
  const restFailing =
    (status: number): GitLabTransport['rest'] =>
    () =>
      Promise.reject(new ApiRequestError(`Failed to fetch REST API: ${status}`, { status }));

  // Two causes, one token: the type carrying line counts is denied to it, and so is every work
  // item, which is the only object an assigned epic can be reached as.
  it('withholds diff statistics and assigned epics from a fine-grained token', async () => {
    expect(await probeAgainst(enterpriseEdition, grantedToken)).toEqual({
      ...EVERY_CAPABILITY,
      diffStats: false,
      assignedEpics: false,
    });
  });

  it('keeps them for a legacy token', async () => {
    expect(await probeAgainst(enterpriseEdition, legacyToken)).toEqual(EVERY_CAPABILITY);
  });

  // The field arrived in 18.11. An instance old enough to omit it is old enough to have no
  // fine-grained tokens to report, so its absence is an answer rather than a gap.
  it('keeps them on an instance whose token entity predates the field', async () => {
    const noSuchField: GitLabTransport['rest'] = <T>(): Promise<T> => Promise.resolve({ id: 1 } as T);

    expect(await probeAgainst(enterpriseEdition, noSuchField)).toEqual(EVERY_CAPABILITY);
  });

  // Every scope a legacy token can carry reaches this endpoint, so the only 403 it raises is the
  // one a fine-grained token gets for lacking `Personal Access Token: Read`. The refusal answers.
  it('reads a refusal to describe the token as the token being fine-grained', async () => {
    expect(await probeAgainst(enterpriseEdition, restFailing(403))).toEqual({
      ...EVERY_CAPABILITY,
      diffStats: false,
      assignedEpics: false,
    });
  });

  // Guessing `false` drops four charts over one bad request; guessing `true` sends a query that
  // fails the whole run. Neither is worth a server error — and a 500 is retried to exhaustion
  // first, so what throws here is a condition that survived five attempts.
  it.each([500, 404])('throws rather than guessing, on a %i', async (status) => {
    await withoutRetryBackoff(() =>
      expect(probeAgainst(enterpriseEdition, restFailing(status))).rejects.toThrow(
        'Failed to process run_capabilities',
      ),
    );
  });
});

describe('a probe that could not reach the instance', () => {
  const rejectsWith = (error: unknown): Promise<RunCapabilities> =>
    probeAgainst(<T>(): Promise<T> => Promise.reject(error));

  // Answering `false` here would drop every epic from a report over one bad request, and the
  // run would succeed while saying the instance cannot do epics.
  it('throws rather than reporting the field absent, on an expired token', async () => {
    await expect(rejectsWith(new ApiRequestError('Invalid token', { status: 401 }))).rejects.toThrow(
      'Failed to process run_capabilities',
    );
  });

  // What gitlab.com answers an unfiltered `issues` query: a real GraphQL error, no `extensions`
  // at all. Reading "no code" as "field absent" would turn every EE instance into a CE one.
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
    expect(analyzeDocument(document).operationName).toBeDefined();
  });

  it.each(builders)('%s asks for nothing the community edition rejects', (_name, build) => {
    const document = build(NO_CAPABILITY);

    expect(ENTERPRISE_SELECTIONS.filter((field) => document.includes(field))).toEqual([]);
    expect(analyzeDocument(document).operationName).toBeDefined();
  });

  it.each(builders)('%s is still a document the community edition accepts', async (_name, build) => {
    const client = new GitLabApiClient('test-token', 'https://gitlab.example.com', permissiveDependencies().logger, {
      gql: communityEdition,
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    await expect(client.fetchGql(build(NO_CAPABILITY), {})).resolves.toEqual({});
  });

  // `diffStats` is `[DiffStats!]`, so a token refused the element type nulls the whole list and
  // GitLab answers 200 with a field error, failing the page rather than the field. Not asking is
  // the only way the query survives, which makes this assertion the thing keeping the run alive.
  it.each(MERGE_REQUEST_VARIANTS)(
    'the $mrType merge request query asks for diffStats only when the run can read them',
    (variant) => {
      const withoutDiffStats = mergeRequestsQuery(variant, { ...EVERY_CAPABILITY, diffStats: false });

      expect(mergeRequestsQuery(variant, EVERY_CAPABILITY)).toContain('diffStats');
      expect(withoutDiffStats).not.toContain('diffStats');
      expect(analyzeDocument(withoutDiffStats).operationName).toBeDefined();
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
  // The linked work item probe is not among them: the field is community edition, and what it
  // answers is a question about the token rather than about the instance's edition.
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

/**
 * The one thing the run measures about itself and does not publish. It decides how many requests
 * the graph's issue-to-issue edges cost, and nothing about whether they are drawn — which is why
 * it is not in `RunCapabilities`, and why it is asserted here rather than through the file.
 */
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

  // Every node of the connection comes back `null` for one, with no error and every edge gone.
  // `network_graph/queries/linked_issues.ts` says why, and when it was last checked.
  it('it cannot, for a fine-grained token, however much the instance carries', async () => {
    await expect(batchedFor(enterpriseEdition, grantedToken)).resolves.toBe(false);
  });

  // An Experiment introduced in 17.8: an older instance rejects the whole query rather than the
  // field, so asking anyway loses every edge over one validation error.
  it('it cannot, on an instance that predates the field', async () => {
    await expect(batchedFor(withoutLinkedWorkItems)).resolves.toBe(false);
  });

  // Reading it early would answer for a token nothing has asked about yet, and the answer that
  // costs nothing to give — `false` — is the one that quietly spends a request per issue.
  it('is not answerable before the probes have run', () => {
    expect(() => new CapabilityETLProcessor(permissiveDependencies()).batchedIssueLinks).toThrow(
      'has not probed what its token and instance can answer',
    );
  });
});

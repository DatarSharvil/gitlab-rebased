import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY as EVERY_ONE, type RunCapabilities } from '~/shared/capabilities';
import type { GitLabTransport } from '../client';
import type { ETLConfig } from '../config';
import { issueAssignedQuery, issueAuthoredQuery } from '../issues/issue_fetch';
import { mergeRequestsQuery } from '../merge_request/merge_request_fetch';
import { MERGE_REQUEST_VARIANTS } from '../merge_request/merge_request_variants';
import { ApiRequestError } from '../run/request_failure';
import { askedFor } from '../testing/asked_for';
import { NO_CAPABILITY, permissiveDependencies } from '../testing/etl_harness';
import { failing } from '../testing/failing';
import { type DoubleOptions, gitlabDouble } from '../testing/gitlab_double';
import { CapabilityETLProcessor } from './capabilities_etl';
import { issueWeightProbe } from './capabilities_fetch';

// salsa.debian, gnome, kde and freedesktop answer an enterprise field with 200 and no `data`.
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

const { activityEvents: _decidedLater, ...EVERY_CAPABILITY } = EVERY_ONE;

const COMMUNITY_EDITION = ['Issue.weight', 'Issue.blockedByIssues', 'Issue.epic', 'Group.epic'] as const;

const probeAgainst = (transport: GitLabTransport, overrides: Partial<ETLConfig> = {}): Promise<RunCapabilities> =>
  new CapabilityETLProcessor(permissiveDependencies(overrides, transport)).process();

describe('asking the instance what it can answer', () => {
  it('reports no enterprise capability on an instance that rejects the enterprise fields', async () => {
    expect(await probeAgainst(gitlabDouble({ absentFields: COMMUNITY_EDITION }))).toEqual({
      ...NO_CAPABILITY,
      diffStats: true,
      privateWork: true,
      achievements: true,
    });
  });

  it('needs both the issue and the group half before it claims epics', async () => {
    expect(await probeAgainst(gitlabDouble({ absentFields: ['Group.epic'] }))).toEqual({
      ...EVERY_CAPABILITY,
      epics: false,
      assignedEpics: false,
    });
  });
});

// `DiffStats` has no `authorize_granular_token`, so this asks about the token rather than the instance.
describe('asking the token what it may read', () => {
  const FILTERED: RunCapabilities = {
    ...EVERY_CAPABILITY,
    diffStats: false,
    assignedEpics: false,
    achievements: false,
  };

  it.each([
    ['a legacy token', {}, EVERY_CAPABILITY],
    ['a fine-grained token', { granularToken: true }, FILTERED],
    // An OAuth token holds a legacy scope, so nothing a granular scope filters is filtered for it.
    ['an OAuth token', { oauthToken: true }, EVERY_CAPABILITY],
  ] satisfies [string, DoubleOptions, RunCapabilities][])(
    'reports what %s collects',
    async (_case, token, expected) => {
      expect(await probeAgainst(gitlabDouble(token))).toEqual(expected);
    },
  );
});

// Before 19.6 a flag that may be off, and a fine-grained token, both answer awards with an empty list and no error.
describe('asking whether the reader’s awards can be trusted', () => {
  it.each([
    ['an instance counting achievements, with a legacy token', {}, true],
    ['an instance from before achievements were counted', { absentFields: ['User.achievementCounts'] }, false],
    ['a fine-grained token', { granularToken: true }, false],
  ] satisfies [string, DoubleOptions, boolean][])(
    'reports whether %s gathers them',
    async (_case, options, expected) => {
      const { achievements } = await probeAgainst(gitlabDouble(options));

      expect(achievements).toBe(expected);
    },
  );
});

describe('asking the run what it was told to gather', () => {
  it('reports no private work for a run told to gather what is public', async () => {
    expect(await probeAgainst(gitlabDouble(), { publicOnly: true })).toEqual({
      ...EVERY_CAPABILITY,
      privateWork: false,
    });
  });

  it('promises no notice of the private work a public-only run leaves out', async () => {
    const dependencies = permissiveDependencies(
      { publicOnly: true },
      gitlabDouble({ absentFields: COMMUNITY_EDITION }),
    );

    await new CapabilityETLProcessor(dependencies).process();

    expect(dependencies.logger.warnings).toEqual([expect.stringContaining('epics')]);
    expect(dependencies.logger.warnings).toEqual([expect.not.stringContaining('private work')]);
  });

  it('costs no request, so a public-only run asks for what any run asks for', async () => {
    const asked = async (publicOnly: boolean): Promise<string[]> => {
      const { transport, documents } = askedFor(gitlabDouble());
      await probeAgainst(transport, { publicOnly });
      return documents;
    };

    expect(await asked(true)).toEqual(await asked(false));
  });
});

describe('a probe that could not reach the instance', () => {
  const rejectsWith = (error: unknown): Promise<RunCapabilities> => probeAgainst(failing(gitlabDouble(), () => error));

  it('throws rather than reporting the field absent, on an expired token', async () => {
    await expect(rejectsWith(new ApiRequestError('Invalid token', { status: 401 }))).rejects.toThrow(
      'Failed to process probed_capabilities',
    );
  });

  it('throws rather than reporting the field absent, on a GraphQL error carrying no code', async () => {
    await expect(
      rejectsWith(
        new ApiRequestError('You must provide at least one filter argument for this query', {
          status: 200,
          graphQLErrors: [{ message: 'You must provide at least one filter argument for this query', extensions: {} }],
        }),
      ),
    ).rejects.toThrow('Failed to process probed_capabilities');
  });
});

describe('reading the validator rejection', () => {
  const answeringWeightWith = (error: ApiRequestError): GitLabTransport => {
    const double = gitlabDouble();
    return {
      ...double,
      envelope: async (operations, signal) =>
        (await double.envelope(operations, signal)).map((answer, at) =>
          operations[at]?.query === issueWeightProbe ? { error } : answer,
        ),
    };
  };

  it.each([
    ['another field', undefinedFieldError('Issue', 'blockedByIssues')],
    ['the same field on another type', undefinedFieldError('Group', 'weight')],
  ])('throws rather than reporting a field absent, on a rejection naming %s', async (_case, error) => {
    await expect(probeAgainst(answeringWeightWith(error))).rejects.toThrow('Failed to process probed_capabilities');
  });
});

describe('emitting the query the instance can answer', () => {
  const ENTERPRISE_SELECTIONS = ['weight', 'epic', 'blockedByIssues'];

  const builders: [string, (capabilities: RunCapabilities) => string][] = [
    ['issueAuthoredQuery', issueAuthoredQuery],
    ['issueAssignedQuery', issueAssignedQuery],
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

  // `diffStats` is `[DiffStats!]`: a token refused the element fails the page, not the field, so it is not asked.
  it.each(MERGE_REQUEST_VARIANTS)(
    'the $mrType merge request query asks for diffStats only when the run can read them',
    (variant) => {
      const withoutDiffStats = mergeRequestsQuery(variant, { ...EVERY_CAPABILITY, diffStats: false });

      expect(mergeRequestsQuery(variant, EVERY_CAPABILITY)).toContain('diffStats');
      expect(withoutDiffStats).not.toContain('diffStats');
    },
  );
});

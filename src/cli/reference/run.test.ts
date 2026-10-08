import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { projectDetailsFullPathQuery, projectDetailsGidQuery } from '../projects/project_info_fetch';
import { errorChain } from '../run/logger';
import type { DoubleOptions } from '../testing/gitlab_double';
import { CALIBRATED_WORLD, type WorldProject } from '../testing/world';
import {
  capturedFiles,
  capturedRequests,
  publishedChanges,
  type ReferenceRun,
  type RequestCounts,
  referenceRun,
  requestChanges,
  requestsOf,
} from './run';

const namedBy =
  (held: readonly { id: number; gid: string; fullPath: string }[]) =>
  (ref: string): string =>
    held.find(({ id, gid, fullPath }) => [String(id), gid, fullPath].includes(ref))?.fullPath ?? ref;

const projectNamed = namedBy(CALIBRATED_WORLD.projects);
const groupNamed = namedBy(CALIBRATED_WORLD.groups);

const lookups = ({ documents, variables, urls }: ReferenceRun['asked']): string[] => [
  ...documents.flatMap((document, at) => {
    const { gid, fullPath } = variables[at] as { gid?: string[]; fullPath?: string };
    if (document === projectDetailsGidQuery)
      return (gid ?? []).map((one) => `project ${projectNamed(one)} over GraphQL`);
    if (document === projectDetailsFullPathQuery) return [`project ${projectNamed(fullPath ?? '')} over GraphQL`];
    return [];
  }),
  ...urls.flatMap((url) => {
    const [, collection, ref] = /^\/api\/v4\/(projects|groups)\/([^/]+)$/.exec(new URL(url).pathname) ?? [];
    if (ref === undefined) return [];
    const named = collection === 'projects' ? projectNamed : groupNamed;
    return [`${collection === 'projects' ? 'project' : 'group'} ${named(decodeURIComponent(ref))} over REST`];
  }),
];

const repeated = (names: readonly string[]): string[] => [
  ...new Set(names.filter((name, at) => names.indexOf(name) !== at)),
];

describe('the reference run', () => {
  let first: ReferenceRun;
  let second: ReferenceRun;
  let recorded: RequestCounts;

  beforeAll(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    first = await referenceRun();
    second = await referenceRun();
    recorded = await capturedRequests();
  }, 60_000);

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('publishes the same bytes when the same input is gathered again', () => {
    expect([...second.published]).toEqual([...first.published]);
  });

  it('publishes exactly what the committed captures hold', async () => {
    expect(
      publishedChanges(await capturedFiles(), first.published),
      'The reference run no longer publishes what src/cli/reference/expected/ holds. If that is intended, run `pnpm reference:capture`, and let the diff be reviewed as the published data it is.',
    ).toEqual([]);
  });

  it('costs exactly what the committed census records', () => {
    expect(
      requestChanges(recorded, requestsOf(first)),
      'The reference run no longer costs what src/cli/reference/census.json records. If that is intended — an optimisation that saves requests, or a feature worth what it spends — run `pnpm reference:capture`, and let the new figures be reviewed as part of this change.',
    ).toEqual([]);
  });

  it('asks about each project and group once, whether by id, global id or path', () => {
    expect(
      repeated(lookups(first.asked)),
      'The reference run asked about these more than once. ProjectInfoClient and GroupInfoClient answer every later ask out of the first.',
    ).toEqual([]);
  });
});

const most = <T>(records: readonly T[], count: (record: T) => number): T =>
  records.reduce((best, record) => (count(record) > count(best) ? record : best));

const readable = <T extends { project: WorldProject }>(records: readonly T[]): T[] =>
  records.filter(({ project }) => project.fullPath !== CALIBRATED_WORLD.closedProject.fullPath);

const busiestMergeRequest = most(readable(CALIBRATED_WORLD.mergeRequests), (mr) => mr.pipelines.length);
const busiestIssue = most(
  readable(CALIBRATED_WORLD.issues).filter(({ variant }) => variant !== 'Related'),
  (issue) => issue.noteAuthors.length,
);

const PAGED_AT = 4;

describe('the reference run, against a GitLab that times out', () => {
  let captured: ReadonlyMap<string, string>;
  let recorded: RequestCounts;

  beforeAll(async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    captured = await capturedFiles();
    recorded = await capturedRequests();
  });

  afterAll(() => {
    vi.restoreAllMocks();
  });

  it('has a merge request and an issue with more to page than the page they are paged at', () => {
    expect(busiestMergeRequest.pipelines.length).toBeGreaterThan(PAGED_AT * 2);
    expect(busiestIssue.noteAuthors.length).toBeGreaterThan(PAGED_AT * 2);
  });

  it.each<[string, DoubleOptions]>([
    ['every batch of more than one record', { timesOutOver: 1 }],
    ['every batch of more than six records', { timesOutOver: 6 }],
    [
      "one merge request's pipelines at any page above a few",
      { slowConnections: [{ record: busiestMergeRequest.gid, connection: 'pipelines', timesOutOver: PAGED_AT }] },
    ],
    [
      "one issue's comments at any page above a few",
      { slowConnections: [{ record: busiestIssue.gid, connection: 'notes', timesOutOver: PAGED_AT }] },
    ],
  ])('publishes its captures where GitLab times out on %s', async (_, timingOut) => {
    const run = await referenceRun(timingOut);

    expect(publishedChanges(captured, run.published)).toEqual([]);
    expect(run.totalRequests).toBeGreaterThan(recorded.total);
  });

  it.each([
    ["a merge request's pipelines", busiestMergeRequest.gid, 'pipelines', 'MRPipelines'],
    ["an issue's comments", busiestIssue.gid, 'notes', 'IssueComments'],
  ] as const)(
    'stops, naming the query, where GitLab times out on %s at a page of one',
    async (_, record, connection, query) => {
      const run = referenceRun({ slowConnections: [{ record, connection, timesOutOver: 0 }] });

      expect(errorChain(await run.catch((error: unknown) => error))).toContainEqual(
        expect.stringContaining(`GitLab timed out answering GQL (${query})`),
      );
    },
  );
});

describe('the recorded census', () => {
  it.each([
    ['is not the shape a capture writes', JSON.stringify({ total: 42 })],
    ['is not JSON at all', '{ "total": 42,'],
  ])('refuses a census that %s', async (_, contents) => {
    const elsewhere = await mkdtemp(join(tmpdir(), 'rebased-malformed-census-'));

    try {
      await writeFile(join(elsewhere, 'census.json'), contents);

      await expect(capturedRequests(join(elsewhere, 'census.json'))).rejects.toThrow(/census\.json is not a reference/);
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });
});

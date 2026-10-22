import { describe, expect, it } from 'vitest';
import { around, type GitLabTransport } from '../client';
import { ApiRequestError } from '../run/request_failure';
import { liveDependencies, withoutRetryBackoff } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type WorldEvent } from '../testing/world';
import { ContributionETLProcessor } from './contribution_etl';

const commentedOn = (noteable_type: string, noteable_id: number, internal: boolean): WorldEvent => ({
  project: WORLD.openProject,
  action_name: 'commented on',
  target_type: 'Note',
  target_id: 1,
  created_at: `${WORLD.year}-06-01T09:00:00Z`,
  note: { noteable_type, noteable_id, confidential: internal, internal },
});

const pushes = (count: number, month: string, days = 28): WorldEvent[] =>
  Array.from({ length: count }, (_, at) => ({
    project: WORLD.openProject,
    action_name: 'pushed to',
    target_type: null,
    target_id: null,
    created_at: `${WORLD.year}-${month}-${String(1 + (at % days)).padStart(2, '0')}T09:00:00Z`,
  }));

const gathered = async (
  events: WorldEvent[],
  publicIssueIds: string[] = [],
  answering = (double: GitLabTransport) => double,
) => {
  const dependencies = liveDependencies(answering(gitlabDouble({}, { ...WORLD, events })));
  dependencies.gathered.add('issues', {
    publicIssues: publicIssueIds.map((id) => ({ id })),
    privateIssues: [],
  } as never);

  return { ...(await new ContributionETLProcessor(dependencies).process()), logger: dependencies.logger };
};

describe('a contribution in a public project', () => {
  it('lands in the private bucket as a comment on an issue the run holds as confidential, or as an internal note', async () => {
    const { publicContributions, privateContributions } = await gathered(
      [
        commentedOn('Issue', 500, false),
        commentedOn('Issue', 600, false),
        commentedOn('MergeRequest', 10, true),
        commentedOn('MergeRequest', 10, false),
      ],
      ['gid://gitlab/Issue/500'],
    );

    expect(publicContributions).toHaveLength(2);
    expect(privateContributions).toEqual([
      { createdAt: `${WORLD.year}-06-01T09:00:00Z`, action: 'commented' },
      { createdAt: `${WORLD.year}-06-01T09:00:00Z`, action: 'commented' },
    ]);
  });
});

describe('the Events API walk', () => {
  it('gets all 15,000 events of a year with a month past the last page GitLab names and a month answered 500 twice', async () => {
    let june = 0;
    const refusingJune = (double: GitLabTransport) =>
      around(double, (send, signal, request) => {
        if (!('rest' in request && request.rest.includes(`after=${WORLD.year}-05-31&before=${WORLD.year}-07-01`))) {
          return send(signal);
        }
        june++;
        return Promise.reject(new ApiRequestError('500 Internal Server Error', { status: 500 }));
      });
    const events = [...pushes(11_000, '03'), ...pushes(4_000, '06')];

    const { publicContributions } = await withoutRetryBackoff(() => gathered(events, [], refusingJune));

    expect(publicContributions).toHaveLength(15_000);
    expect(june).toBe(2);
  });

  it('says what it dropped where one day is past the last page GitLab names', async () => {
    const { publicContributions, logger } = await gathered(pushes(10_200, '03', 1));

    expect(publicContributions).toHaveLength(10_100);
    expect(logger.warnings).toEqual([expect.stringContaining('1 days of events')]);
  });
});

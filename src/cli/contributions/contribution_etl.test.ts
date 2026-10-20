import { describe, expect, it } from 'vitest';
import { liveDependencies } from '../testing/etl_harness';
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

const gathered = async (events: WorldEvent[], publicIssueIds: string[]) => {
  const dependencies = liveDependencies(gitlabDouble({}, { ...WORLD, events }));
  dependencies.gathered.add('issues', {
    publicIssues: publicIssueIds.map((id) => ({ id })),
    privateIssues: [],
  } as never);

  return new ContributionETLProcessor(dependencies).process();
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

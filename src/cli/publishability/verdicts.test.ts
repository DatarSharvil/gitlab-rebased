import { describe, expect, it } from 'vitest';
import { GitLabApiClient } from '../client';
import { askedFor } from '../testing/asked_for';
import { testConfig } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { silentLogger } from '../testing/silent_logger';
import { openProjects, WORLD } from '../testing/world';
import { MERGE_REQUEST } from './privacy';
import { Verdicts } from './verdicts';

const PROJECTS = openProjects(3, 'classified');

const verdictsOver = () => {
  const requests = askedFor(gitlabDouble({}, { ...WORLD, projects: [...WORLD.projects, ...PROJECTS] }));
  const logger = silentLogger();
  const config = testConfig({ instanceUrl: WORLD.instanceUrl, username: WORLD.username });

  return { requests, verdicts: new Verdicts(new GitLabApiClient(logger, requests.transport), logger, config) };
};

const factsOf = PROJECTS.map((project) => ({
  confidential: false,
  projectPath: project.fullPath,
  projectId: project.gid,
  groupRef: project.group.fullPath,
}));

describe('Verdicts.classifyAll', () => {
  it('asks nothing to classify the same records again', async () => {
    const { requests, verdicts } = verdictsOver();
    const first = await verdicts.classifyAll(MERGE_REQUEST, factsOf);
    const asked = requests.documents.length + requests.urls.length;

    expect(await verdicts.classifyAll(MERGE_REQUEST, factsOf)).toEqual(first);
    expect(requests.documents.length + requests.urls.length).toBe(asked);
  });
});

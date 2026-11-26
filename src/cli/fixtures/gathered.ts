import { asyncLocalScope } from '../async_scope';
import { gather } from '../gather';
import type { PublishedData } from '../published_files';
import { toMemory } from '../run/sink';
import { gitlabDouble } from '../testing/gitlab_double';
import { silentLogger } from '../testing/silent_logger';
import { demoWorld, type WorldSubject } from '../testing/world';

export const DEMO_USERNAME = 'rebased-demo';

export const DEMO_SEED = 20261201;

export const gatheredCorpus = async (subject: WorldSubject): Promise<PublishedData> => {
  const { instanceUrl, username, year, capabilities } = subject;
  const sink = toMemory();
  await gather({
    transport: gitlabDouble({}, demoWorld(subject)),
    config: { instanceUrl, username, year, publicOnly: !capabilities.privateWork },
    sink,
    logger: silentLogger(),
    scope: asyncLocalScope(),
  });
  return sink.report();
};

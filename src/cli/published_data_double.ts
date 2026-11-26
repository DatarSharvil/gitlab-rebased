import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { buildFixtures } from './fixtures/builders';
import { buildWorld, DEMO_SEED, DEMO_USERNAME } from './fixtures/world';
import type { PublishedData } from './published_files';

export const CORPUS_YEAR = 2026;

export const CORPUS_INSTANCE = 'https://gitlab.com';

const corpusOf = (capabilities: RunCapabilities): Promise<PublishedData> =>
  buildFixtures(
    buildWorld({
      year: CORPUS_YEAR,
      username: DEMO_USERNAME,
      instanceUrl: CORPUS_INSTANCE,
      capabilities,
      seed: DEMO_SEED,
    }),
  );

/** Built here, not read from output (unit tests run too early); annotated so a drifting builder fails here. */
export const publishedCorpus: PublishedData = await corpusOf(EVERY_CAPABILITY);

export const publicCorpus: PublishedData = await corpusOf({ ...EVERY_CAPABILITY, privateWork: false });

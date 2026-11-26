import { EVERY_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { DEMO_SEED, DEMO_USERNAME, gatheredCorpus } from './fixtures/gathered';
import type { PublishedData } from './published_files';

export const CORPUS_YEAR = 2026;

export const CORPUS_INSTANCE = 'https://gitlab.com';

const corpusOf = (capabilities: RunCapabilities): Promise<PublishedData> =>
  gatheredCorpus({
    year: CORPUS_YEAR,
    username: DEMO_USERNAME,
    instanceUrl: CORPUS_INSTANCE,
    seed: DEMO_SEED,
    capabilities,
  });

/** Gathered here, not read from output (unit tests run too early). */
export const publishedCorpus: PublishedData = await corpusOf(EVERY_CAPABILITY);

export const publicCorpus: PublishedData = await corpusOf({ ...EVERY_CAPABILITY, privateWork: false });

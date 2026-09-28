import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { buildFixtures } from './fixtures/builders';
import { buildWorld, DEMO_SEED, DEMO_USERNAME } from './fixtures/world';
import type { PublishedData } from './published_data';

/** A figure computed over a year has to be asked about this one. */
export const CORPUS_YEAR = 2026;

export const CORPUS_INSTANCE = 'https://gitlab.com';

/** Built here, not read from output (unit tests run too early); annotated so a drifting builder fails here. */
export const publishedCorpus: PublishedData = buildFixtures(
  buildWorld({
    year: CORPUS_YEAR,
    username: DEMO_USERNAME,
    instanceUrl: CORPUS_INSTANCE,
    capabilities: EVERY_CAPABILITY,
    seed: DEMO_SEED,
  }),
);

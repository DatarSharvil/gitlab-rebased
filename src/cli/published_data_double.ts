import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { buildFixtures } from './fixtures/builders';
import { buildWorld } from './fixtures/world';
import type { PublishedData } from './published_data';

/** The year the corpus below is built for, which a figure over a year has to be asked about. */
export const CORPUS_YEAR = 2026;

/**
 * One published data set, built here rather than read back out of the output directory, which unit
 * tests run too early to have. A suite that reads generated output passes on a developer's machine
 * for reasons CI does not have.
 *
 * Shared because a projection test's claim is that narrowing a record loses nothing a figure
 * needs, and a corpus assembled to suit one test proves that of nothing: every field of every
 * record kind is here, under one seed, whoever is asking.
 *
 * Annotated rather than inferred: this stands in for what `readPublishedData` hands a page, so a
 * builder that stops producing that shape has to fail here rather than in the tests reading it.
 */
export const publishedCorpus: PublishedData = buildFixtures(
  buildWorld({
    year: CORPUS_YEAR,
    username: 'rebased-demo',
    instanceUrl: 'https://gitlab.com',
    capabilities: EVERY_CAPABILITY,
    seed: 20261201,
  }),
);

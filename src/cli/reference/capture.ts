import { relative } from 'node:path';
import { describeRun } from '../gather';
import { logger } from '../logger';
import { CENSUS_FILE, capture, EXPECTED_DIR, referenceRun } from './run';

/**
 * Recaptures the reference run: what it published, and what it cost to publish it.
 *
 * Deliberate, and separate from the suite that compares against it: a flag on the test that
 * accepted whatever the run produced would be run reflexively on a red suite, which is the one
 * moment the difference wants reading. What lands here lands in the diff of the change that caused
 * it — the output reviewed as published data, the census as the price of the change.
 */
const run = await referenceRun();
await capture(run);

logger.success(`Captured ${run.published.size} published files into ${relative(process.cwd(), EXPECTED_DIR)}`);
logger.success(`Recorded what they cost in ${relative(process.cwd(), CENSUS_FILE)}`);
for (const line of describeRun(run)) {
  logger.info(line);
}

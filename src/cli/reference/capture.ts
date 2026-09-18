import { relative } from 'node:path';
import { describeRun } from '../gather';
import { logger } from '../run/logger';
import { CENSUS_FILE, capture, EXPECTED_DIR, referenceRun } from './run';

// Not an --update flag on the comparing suite: that gets run reflexively on red, when the difference wants reading.
const run = await referenceRun();
await capture(run);

logger.success(`Captured ${run.published.size} published files into ${relative(process.cwd(), EXPECTED_DIR)}`);
logger.success(`Recorded what they cost in ${relative(process.cwd(), CENSUS_FILE)}`);
for (const line of describeRun(run)) {
  logger.info(line);
}

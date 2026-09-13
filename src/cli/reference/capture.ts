import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { logger } from '../logger';
import { describeRun, EXPECTED_DIR, referenceRun } from './run';

/**
 * Recaptures the reference run's published output, and says what the run cost.
 *
 * Deliberate, and separate from the suite that compares against it: a flag on the test that
 * accepted whatever the run produced would be run reflexively on a red suite, which is the one
 * moment the difference wants reading. What lands here lands in the diff of the change that caused
 * it, and is reviewed as published data.
 */
const run = await referenceRun();

// Emptied rather than written over, and only once the run has produced something to replace it
// with. A published file that was renamed or dropped otherwise leaves a capture nothing compares
// against, for a suite to report and a person to delete by hand — and a directory that is not
// exactly what the run wrote is not a capture of it. Nothing is lost that git does not hold.
await rm(EXPECTED_DIR, { recursive: true, force: true });
await mkdir(EXPECTED_DIR, { recursive: true });
await Promise.all([...run.published].map(([file, content]) => writeFile(join(EXPECTED_DIR, `${file}.json`), content)));

logger.success(`Captured ${run.published.size} published files into ${relative(process.cwd(), EXPECTED_DIR)}`);
for (const line of describeRun(run)) {
  logger.info(line);
}

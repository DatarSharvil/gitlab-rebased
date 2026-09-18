import { describeRun } from '../gather';
import { logger } from '../run/logger';
import { referenceRun } from './run';

// Separate from the capture: reading what a run costs must not rewrite the pinned output.
for (const line of describeRun(await referenceRun())) {
  logger.info(line);
}

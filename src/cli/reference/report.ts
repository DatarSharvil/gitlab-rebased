import { describeRun } from '../gather';
import { logger } from '../logger';
import { referenceRun } from './run';

/**
 * What the reference run costs, without touching what it published. Separate from the capture
 * because reading the cost must not rewrite the pinned output: a maintainer asking how many
 * requests a change added would otherwise have to dirty the golden master to find out.
 */
for (const line of describeRun(await referenceRun())) {
  logger.info(line);
}

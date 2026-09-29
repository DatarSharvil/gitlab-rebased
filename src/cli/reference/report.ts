import { describeRun } from '../gather';
import { logger } from '../run/logger';
import { referenceRun } from './run';

for (const line of describeRun(await referenceRun())) {
  logger.info(line);
}

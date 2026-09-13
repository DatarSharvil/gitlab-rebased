import { Command } from 'commander';
import { saveToDotEnv } from '../config';
import { describeRun, gather } from '../gather';
import { errorChain, logger } from '../logger';
import { PUBLISHED_DATA_DIR } from '../published_data';
import { readTape, replaying } from './tape';

/**
 * The recorded gather again, from the tape instead of the API: no token, nothing to reach, no rate
 * limit spent. The run it replays is the one the tape names, so the only thing that can differ
 * between two replays is the code between the answers and the published files.
 */
const program = new Command()
  .name('tape-replay')
  .description('Run the gather from a recorded tape, with no token and no network')
  .requiredOption('--tape <file>', 'The tape to replay')
  .parse();

try {
  const tape = await readTape(program.opts<{ tape: string }>().tape);
  logger.info(`Replaying the gather recorded ${tape.recordedAt}`);

  const cost = await gather(replaying(tape), { ...tape.run, outputPath: PUBLISHED_DATA_DIR }, logger);
  await saveToDotEnv(tape.run, logger);

  for (const line of describeRun(cost)) {
    logger.info(line);
  }
} catch (error) {
  for (const line of errorChain(error)) {
    logger.error(line);
  }
  process.exit(1);
}

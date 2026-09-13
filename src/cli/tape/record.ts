import { Command } from 'commander';
import { GitLabApiClient, httpTransport } from '../client';
import { parseYear, saveToDotEnv } from '../config';
import { describeRun, gather } from '../gather';
import { errorChain, logger } from '../logger';
import { PUBLISHED_DATA_DIR } from '../published_data';
import { verifyToken } from '../token';
import { assertRecordable, recordingWarning, TapeRecorder, tapeFor, writeTape } from './tape';

/**
 * One real gather, recorded at the transport so it can be replayed offline for ever: no token, no
 * network, no rate limit, against data that is a real account rather than a synthetic world.
 *
 * It is an ordinary run besides — the same pipeline, writing the same published files — so the
 * recording costs nothing over running the CLI, and the report it leaves is a reading about a real
 * gather rather than about one answered from memory.
 */
const program = new Command()
  .name('tape-record')
  .description('Record one real gather to a tape, so the same run can be replayed offline')
  .requiredOption('-u, --username <username>', 'GitLab username to gather for')
  .option('-i, --instanceUrl <instance>', 'GitLab instance to gather from', 'https://gitlab.com')
  .option(
    '-y, --year <year>',
    'Four-digit year to gather',
    (value) => parseYear(value, 'GITLAB_YEAR'),
    new Date().getFullYear(),
  )
  .option('-t, --token <token>', 'GitLab API token', process.env.GITLAB_TOKEN)
  .option('--tape <file>', 'Where to write the tape, if not under the tapes directory')
  .parse();

const options = program.opts<{
  username: string;
  instanceUrl: string;
  year: number;
  token?: string;
  tape?: string;
}>();

if (!options.token) {
  logger.error('A GitLab API token is required. Set GITLAB_TOKEN, or pass --token.');
  process.exit(1);
}

const run = { instanceUrl: options.instanceUrl, username: options.username, year: options.year };
const destination = options.tape ?? tapeFor(run);
const recorder = new TapeRecorder();
const recording = recorder.recording(httpTransport(options.token, options.instanceUrl));

try {
  // Before the run, not after it. A gather takes a quarter of an hour, and a destination it cannot
  // write to is worth knowing about while there is still nothing to lose by stopping.
  await assertRecordable(destination);

  for (const line of recordingWarning(destination)) {
    logger.warning(line);
  }

  await verifyToken(
    new GitLabApiClient(options.token, options.instanceUrl, logger, recording),
    options.instanceUrl,
    options.username,
    logger,
  );

  const cost = await gather(recording, { ...run, outputPath: PUBLISHED_DATA_DIR }, logger);

  // Only now, and only for a run that finished: a tape of half a gather replays half a gather, and
  // the freeze would then hold that half in place of the recording somebody meant to make.
  await writeTape(destination, recorder.tape(run));
  await saveToDotEnv(run, logger);

  logger.success(`Recorded to ${destination}. It is frozen: replay it, and do not record over it.`);
  for (const line of describeRun(cost)) {
    logger.info(line);
  }
} catch (error) {
  for (const line of errorChain(error)) {
    logger.error(line);
  }
  process.exit(1);
}

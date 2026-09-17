import { Command } from 'commander';
import { answerSchema, PUBLISH_PATH } from '~/shared/publishing';
import { DOT_ENV, type RecordedRun, readFromDotEnv } from './dot_env';
import { errorChain, logger } from './logger';
import { fromDirectory, PUBLISHED_DATA_DIR, readPublishedData } from './published_data';

/** One way out, so every failure here reads alike rather than some of them as a stack trace. */
const fail = (error: unknown): never => {
  for (const line of errorChain(error)) logger.error(line);
  process.exit(1);
};

const program = new Command()
  .name('publish-report')
  .description('Send a report the CLI wrote to a service, which stores it and serves it at a URL')
  .requiredOption('-s, --service <url>', 'The service to send it to')
  .option('-t, --token <token>', 'A token for the account the report is about', process.env.GITLAB_TOKEN)
  .option('-d, --directory <path>', 'The published files to send', PUBLISHED_DATA_DIR)
  .option('-e, --env <path>', 'The file the run recorded itself in, beside them', DOT_ENV)
  .option('-y, --year <year>', 'The year the report is of, where that file does not say')
  .option('-i, --instanceUrl <url>', 'The instance it was gathered from, where that file does not say')
  .parse();

const options = program.opts<{
  service: string;
  token?: string;
  directory: string;
  env: string;
  year?: string;
  instanceUrl?: string;
}>();

const token = options.token ?? fail('No token for the account this report is about: set GITLAB_TOKEN or pass --token.');

if (!URL.canParse(options.service)) {
  fail(`--service is not an address this could send anything to: ${options.service}`);
}

// No such file is not a failure here: both fields it would have carried can be given on the command
// line, and the check below is what says which are still missing. Any other failure is — an `--env`
// pointing at a directory would otherwise read as two fields nobody stated.
const recorded: RecordedRun = await readFromDotEnv(options.env).catch((error: NodeJS.ErrnoException) =>
  error.code === 'ENOENT' ? {} : fail(error),
);

// The service records the rest of the provenance itself: the hour it arrived, because a sender
// choosing that chooses which of two people a released username resolves to, and whose token the
// run held, which the report's own run capability already says.
const stated = {
  year: options.year ?? recorded.year,
  instanceUrl: options.instanceUrl ?? recorded.instanceUrl,
};

const missing = Object.entries(stated)
  .filter(([, value]) => !value)
  .map(([name]) => name);

if (missing.length > 0) {
  fail(`No ${missing.join(', ')} for this report: ${options.env} does not say it, and neither did the command line.`);
}

/** What an empty `missing` means, which the compiler cannot read off a list built at runtime. */
type Stated = { [Name in keyof typeof stated]: NonNullable<(typeof stated)[Name]> };

const { year, instanceUrl } = stated as Stated;

// Through the gate before anything is sent, so a report the service would refuse fails here — off
// the same schemas, with the same message, and without a round trip to read it in a job log.
const report = await readPublishedData(fromDirectory(options.directory)).catch(fail);

const sent = await fetch(new URL(PUBLISH_PATH, options.service), {
  method: 'POST',
  headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
  body: JSON.stringify({ instanceUrl, year, report }),
}).catch(fail);

const read = answerSchema.safeParse(await sent.json().catch(() => undefined));
const answered = read.success
  ? read.data
  : fail(`${options.service} answered ${sent.status} in a shape this does not recognise: is it a Rebased service?`);

if ('refused' in answered) {
  // A line at a time, the refusal naming a file of the report per line where the schemas are what
  // it failed. Never a value out of it: a job log on a fork is published.
  for (const line of answered.refused.split('\n')) logger.error(line);
  process.exit(1);
}

logger.success(`Served at ${new URL(answered.url, options.service).href}`);

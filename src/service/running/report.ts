import { Command } from 'commander';
import { federatedToken, postNote, type Reporting, reportSeason } from '../season/reporting';
import { fail, theTerminal } from './failing';

const env = process.env;

const program = new Command()
  .name('season-report')
  .description("Post the season's numbers on team-task#1051, as whoever REBASED_REPORT_TOKEN is")
  .option('--dry-run', 'Print the note to this terminal and post nothing')
  .parse();

const required = (name: string): string => env[name] || fail(new Error(`Set ${name}: see doc/Service.md`));

const ga4Token = (): (() => Promise<string>) | undefined => {
  const { REBASED_GA4_TOKEN: token, REBASED_GCP_PROVIDER: provider, REBASED_GCP_SERVICE_ACCOUNT: serviceAccount } = env;

  if (token) return async () => token;
  if (provider && serviceAccount) {
    return () => federatedToken(fetch, { provider, serviceAccount, idToken: required('REBASED_GCP_ID_TOKEN') });
  }
  return undefined;
};

const token = ga4Token();
const property = env.REBASED_GA4_PROPERTY;
const reporting: Reporting = {
  send: fetch,
  gitlab: {
    api: env.CI_API_V4_URL ?? `${required('REBASED_INSTANCE_URL')}/api/v4`,
    token: required('REBASED_REPORT_TOKEN'),
  },
  service: { url: required('REBASED_SERVICE_URL'), token: required('REBASED_STATS_TOKEN') },
  ga4: property && token ? { property, token, quotaProject: env.GOOGLE_CLOUD_QUOTA_PROJECT } : undefined,
  job: env.CI_JOB_URL && env.CI_COMMIT_SHA ? { url: env.CI_JOB_URL, sha: env.CI_COMMIT_SHA } : undefined,
};

try {
  const body = await reportSeason(reporting);

  if (program.opts<{ dryRun?: boolean }>().dryRun) {
    const terminal = theTerminal();

    terminal.write(`${body}\n`);
    terminal.close();
  } else await postNote(body, reporting);
} catch (why) {
  fail(why);
}

import { Command } from 'commander';
import { parseYear } from './command_line';
import { pullReport } from './pulled_report';
import { errorChain, logger } from './run/logger';

const options = new Command()
  .name('report-pull')
  .description('Download a public report from a Rebased service into tmp/published/, with no token')
  .requiredOption('-u, --username <username>', 'GitLab username the report is about')
  .option('-y, --year <year>', 'Four-digit year of the report', (value) => parseYear(value), new Date().getFullYear())
  .requiredOption('--from <url>', 'Address of the Rebased service holding the report')
  .option('--gate <password>', 'Password of a service behind a gate', process.env.REBASED_GATE_PASSWORD)
  .parse()
  .opts<{ username: string; year: number; from: string; gate?: string }>();

try {
  await pullReport({ ...options, logger });
} catch (error) {
  for (const line of errorChain(error)) logger.error(line);
  process.exit(1);
}

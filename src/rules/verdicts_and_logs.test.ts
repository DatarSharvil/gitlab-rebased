import { describe, expect, it } from 'vitest';
import { sourcesOf, tally } from './tree';

const RAW_VISIBILITY = /\.visibility\b/g;
const CONSOLE = /\bconsole\s*\.\s*\w+/g;
const LOG_CALL = /\blogger\s*\.\s*(info|success|warning|error|debug|pastel)\s*\(\s*`([^`]*)`/g;
const SUBJECT = /\bsubject\s*:\s*\([^)]*\)\s*=>\s*()`([^`]*)`/g;
const INTERPOLATION = /\$\{([^}]*)\}/g;
const REF = /\bref\s*\(/;
const IDENTIFYING = /\b(fullPath|projectFullPath|full_path|path|title|name|webUrl|web_url|description|username)\b/;

const identifying = (source: string): string[] =>
  [...source.matchAll(LOG_CALL), ...source.matchAll(SUBJECT)].flatMap(([, , template]) =>
    [...template.matchAll(INTERPOLATION)]
      .map(([, expression]) => expression)
      .filter((expression) => IDENTIFYING.test(expression) && !REF.test(expression)),
  );

describe('the CLI source', () => {
  it('reads a raw visibility field only where a verdict is computed, narrowed, carried or answered', () => {
    expect(tally(sourcesOf('cli'), RAW_VISIBILITY)).toEqual({
      'src/cli/awards/award_bucketing.ts': 1,
      'src/cli/epics/epics_bucketing.ts': 1,
      'src/cli/epics/epics_etl.ts': 1,
      'src/cli/groups/group_info.ts': 2,
      'src/cli/groups/group_info_client.ts': 1,
      'src/cli/issues/issue_etl.ts': 1,
      'src/cli/merge_request/merge_request_bucketing.ts': 1,
      'src/cli/projects/project_info.ts': 2,
      'src/cli/projects/project_info_client.ts': 2,
      'src/cli/publishability/privacy.ts': 2,
      'src/cli/testing/gitlab_double.ts': 2,
    });
  });

  // A banner and a missing-token message, both before there is anything privileged to say.
  it('prints through the Logger, which is what knows who reads it', () => {
    expect(sourcesOf('cli').length).toBeGreaterThan(40);
    const outsideTheLogger = sourcesOf('cli').filter(({ name }) => name !== 'src/cli/run/logger.ts');

    expect(tally(outsideTheLogger, CONSOLE)).toEqual({ 'src/cli/main.ts': 2 });
  });

  it('names a path, a title or an identity outside logger.ref only where the log is not the leak', () => {
    expect(tally(sourcesOf('cli'), ({ source }) => identifying(source).length)).toEqual({
      'src/cli/fixtures/generate.ts': 3,
      'src/cli/main.ts': 1,
      'src/cli/token.ts': 1,
    });
  });

  // Assembled, or the samples read to every other tool here as forgotten template strings.
  const call = (level: string, expression: string) => `this.logger.${level}(\`Working on \${${expression}}\`);`;
  const subject = (expression: string) => `subject: (issue, ref) => \`issue \${${expression}}\`,`;

  it.each([
    ['a path', call('info', 'project.fullPath'), 1],
    ['a title', call('warning', 'issue.title'), 1],
    ['one already wrapped', call('error', 'this.logger.ref(fullPath)'), 0],
    ['a count', call('info', 'issues.length'), 0],
    ['chatter the Logger withholds itself', call('safe', 'project.fullPath'), 0],
    ['a path a redaction names', subject('issue.project.fullPath'), 1],
    ['a path a redaction names through its ref', subject('ref(issue.project.fullPath)'), 0],
    ['a path a published record carries', call('info', 'issue.projectFullPath'), 1],
  ])('finds %s %i times', (_case, line, expected) => {
    expect(identifying(line)).toHaveLength(expected);
  });
});

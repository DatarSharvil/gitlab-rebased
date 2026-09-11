import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The rules in CONTRIBUTING.md that are propositions about the source. Each counts the sites that
// exist rather than judging a new one: an addition fails here and gets ruled on in review.
const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'cli');

const sources = (dir: string = CLI): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      return sources(path);
    }
    return path.endsWith('.ts') && !path.endsWith('.test.ts') ? [path] : [];
  });

const tally = (count: (source: string, file: string) => number): Record<string, number> =>
  Object.fromEntries(
    sources()
      .map((path) => [relative(CLI, path), count(readFileSync(path, 'utf8'), relative(CLI, path))] as const)
      .filter(([, found]) => found > 0)
      .sort(),
  );

const RAW_VISIBILITY = /\.visibility\b/g;
const CONSOLE = /\bconsole\s*\.\s*\w+/g;
const LOG_CALL = /\blogger\s*\.\s*(info|success|warning|error|debug|pastel)\s*\(\s*`([^`]*)`/g;
const INTERPOLATION = /\$\{([^}]*)\}/g;
const IDENTIFYING = /\b(fullPath|full_path|path|title|name|webUrl|web_url|description|username)\b/;

const identifying = (source: string): string[] =>
  [...source.matchAll(LOG_CALL)].flatMap(([, , template]) =>
    [...template.matchAll(INTERPOLATION)]
      .map(([, expression]) => expression)
      .filter((expression) => IDENTIFYING.test(expression) && !expression.includes('loggableRef')),
  );

describe('the CLI source', () => {
  // Classifiers compute a verdict from it, four processors narrow one with it, group_etl
  // publishes it, and merge_request_etl and network_graph_etl each carry it onto a record whose
  // schema checks it.
  it('reads a raw visibility field only where a verdict is computed, narrowed or carried', () => {
    expect(tally((source) => [...source.matchAll(RAW_VISIBILITY)].length)).toEqual({
      'epics/epics_etl.ts': 2,
      'groups/group_etl.ts': 2,
      'groups/group_info.ts': 2,
      'groups/group_info_client.ts': 1,
      'issues/issue_etl.ts': 2,
      'merge_request/merge_request_etl.ts': 2,
      'network_graph/network_graph_etl.ts': 2,
      'projects/project_info.ts': 1,
      'projects/project_info_client.ts': 3,
      'user_info/user_details_etl.ts': 2,
    });
  });

  // A banner and a missing-token message, both before there is anything privileged to say.
  it('prints through the Logger, which is what knows about CI', () => {
    const outsideTheLogger = (source: string, file: string) =>
      file === 'logger.ts' ? 0 : [...source.matchAll(CONSOLE)].length;

    expect(tally(outsideTheLogger)).toEqual({ 'main.ts': 2 });
  });

  // All five name the run's own subject, whom the report publishes on its front page.
  it('names a path, a title or an identity outside loggableRef only where the log is not the leak', () => {
    expect(tally((source) => identifying(source).length)).toEqual({
      'fixtures/generate.ts': 3,
      'main.ts': 1,
      'token.ts': 1,
    });
  });

  it('read the whole CLI to say so', () => {
    expect(sources().length).toBeGreaterThan(40);
  });

  // Assembled, or the samples read to every other tool here as forgotten template strings.
  const call = (level: string, expression: string) => `this.logger.${level}(\`Working on \${${expression}}\`);`;

  it.each([
    ['a path', call('info', 'project.fullPath'), 1],
    ['a title', call('warning', 'issue.title'), 1],
    ['one already wrapped', call('error', 'loggableRef(fullPath)'), 0],
    ['a count', call('info', 'issues.length'), 0],
    ['chatter the Logger withholds itself', call('safe', 'project.fullPath'), 0],
  ])('finds %s %i times', (_case, line, expected) => {
    expect(identifying(line)).toHaveLength(expected);
  });
});

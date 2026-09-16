import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

// The rules in CONTRIBUTING.md that are propositions about the source. Each counts the sites that
// exist rather than judging a new one: an addition fails here and gets ruled on in review.
const tally = (count: (source: string, name: string) => number): Record<string, number> =>
  Object.fromEntries(
    sourcesOf('cli')
      .map(({ name, source }) => [name, count(source, name)] as const)
      .filter(([, found]) => found > 0),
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
  // schema checks it. The project client answers for a project's group as well as the project, so
  // the group's visibility is read where the project's is — narrowed on the way in, and carried to
  // the issue that narrows a verdict with it.
  //
  // The double is the one site that writes a visibility rather than reading one, and so the one
  // whose count says nothing about what gets published: it stands where the instance does, and the
  // field every site above reads is the field it answered with. It is counted anyway, because a
  // list with a hole in it is a list that stops being read.
  it('reads a raw visibility field only where a verdict is computed, narrowed, carried or answered', () => {
    expect(tally((source) => [...source.matchAll(RAW_VISIBILITY)].length)).toEqual({
      'src/cli/epics/epics_etl.ts': 2,
      'src/cli/groups/group_etl.ts': 2,
      'src/cli/groups/group_info.ts': 2,
      'src/cli/groups/group_info_client.ts': 1,
      'src/cli/issues/issue_etl.ts': 3,
      'src/cli/merge_request/merge_request_etl.ts': 2,
      'src/cli/network_graph/network_graph_etl.ts': 2,
      'src/cli/projects/project_info.ts': 2,
      'src/cli/projects/project_info_client.ts': 2,
      'src/cli/testing/gitlab_double.ts': 8,
      'src/cli/user_info/user_details_etl.ts': 2,
    });
  });

  // A banner and a missing-token message, both before there is anything privileged to say.
  it('prints through the Logger, which is what knows about CI', () => {
    const outsideTheLogger = (source: string, name: string) =>
      name === 'src/cli/logger.ts' ? 0 : [...source.matchAll(CONSOLE)].length;

    expect(tally(outsideTheLogger)).toEqual({ 'src/cli/main.ts': 2 });
  });

  // Four name the run's own subject, whom the report publishes on its front page. The fifth names
  // the token's owner, who is the subject of every run but a public-only one, and whose own fork
  // publishes the log either way.
  it('names a path, a title or an identity outside loggableRef only where the log is not the leak', () => {
    expect(tally((source) => identifying(source).length)).toEqual({
      'src/cli/fixtures/generate.ts': 3,
      'src/cli/main.ts': 1,
      'src/cli/token.ts': 1,
    });
  });

  it('read the whole CLI to say so', () => {
    expect(sourcesOf('cli').length).toBeGreaterThan(40);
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

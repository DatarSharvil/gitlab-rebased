import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importsOf, ROOT, resolve, type SourceFile, sourcesOf } from './tree';

const THE_LOG = 'src/service/logging/serviceLog.ts';
const THE_CATALOGUE = 'src/service/logging/events.ts';

const CONTRACT = [
  `A line in the service log is an event from ${THE_CATALOGUE}, written through \`log.write\` in ${THE_LOG}:`,
  'a state change, a decision the service made, or a failure, and never narration or a line inside a loop.',
  'ERROR promises somebody has to act; WARNING, degraded but still answering; INFO, lifecycle and product outcomes,',
  'and a refusal by design is never above INFO.',
  'A count or a rate is a metric (#225), not a line.',
  'A field never names a subject: no username, path, title or URL, and a route by its pattern.',
].join(' ');

const IN_THE_BROWSER = ['src/service/gather/GatherCard.vue', 'src/service/gather/gathering.ts'];

const CONSOLE = /\bconsole\s*\.\s*\w+/;
const A_STREAM = /\bprocess\s*\.\s*std(out|err)\b/;

const DOUBLES = 'src/service/testing/';

const THE_TERMINAL_LOGGER = 'src/cli/run/logger.ts';

const takesTheTerminalLogger = ({ name, source }: Pick<SourceFile, 'name' | 'source'>): boolean =>
  importsOf(source).some(
    ({ specifier, bindings }) =>
      bindings.some(({ imported, typeOnly }) => imported === 'logger' && !typeOnly) &&
      resolve(name, specifier) === THE_TERMINAL_LOGGER,
  );

const A_FIELD = /\breadonly\s+([a-z][a-z_]*)\??:/g;
const NAMING_A_SUBJECT = new Set(['user', 'username', 'name', 'path', 'title', 'url', 'subject', 'email', 'query']);

const naming = (pattern: RegExp): string[] =>
  sourcesOf('service')
    .filter(({ name, source }: SourceFile) => !name.startsWith(DOUBLES) && pattern.test(source))
    .map(({ name }) => name);

const fieldsIn = (source: string): string[] => [...source.matchAll(A_FIELD)].map(([, field]) => field);

const namingASubject = (field: string): boolean => field.split('_').some((word) => NAMING_A_SUBJECT.has(word));

describe('what the service writes to its log', () => {
  it('is written through the service log, which is what writes one line of JSON a call', () => {
    expect(
      naming(A_STREAM),
      `Cloud Run reads a line of JSON as fields and anything else as an opaque string. ${CONTRACT}`,
    ).toEqual([THE_LOG]);
    expect(
      naming(CONSOLE),
      `A console line on the server is a line nothing can query. ${CONTRACT} The two allowed run in the viewer's tab, whose console is theirs.`,
    ).toEqual(IN_THE_BROWSER);
  });

  it("is never the command line's logger, which draws for a terminal and says what a server withholds", () => {
    expect(
      sourcesOf('service')
        .filter((file) => !file.name.startsWith(DOUBLES) && takesTheTerminalLogger(file))
        .map(({ name }) => name),
      CONTRACT,
    ).toEqual([]);
  });

  it('is an event whose fields name no subject', () => {
    const fields = fieldsIn(readFileSync(join(ROOT, THE_CATALOGUE), 'utf8'));

    expect(fields).toEqual(expect.arrayContaining(['run_id', 'signal', 'seconds_out']));
    expect(fields.filter(namingASubject), CONTRACT).toEqual([]);
  });

  it('finds a write to a stream', () => {
    expect(A_STREAM.test('process.stdout.write(line);')).toBe(true);
  });

  it.each([
    ['the terminal logger', 'src/service/a.ts', "import { errorChain, logger } from '~/cli/run/logger';", true],
    ['its type alone', 'src/service/a.ts', "import type { Logger } from '~/cli/run/logger';", false],
  ])('finds %s', (_case, name, source, found) => {
    expect(takesTheTerminalLogger({ name, source })).toBe(found);
  });

  it.each([
    ['a username', '    readonly username: string;', true],
    ['a project path', '  readonly project_path?: string;', true],
    ['a route pattern', '    readonly route: string;', false],
    ['a run id', '    readonly run_id: string;', false],
  ])('finds %s among the fields', (_case, line, found) => {
    expect(fieldsIn(line).some(namingASubject)).toBe(found);
  });
});

import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

const THE_LOG = 'src/service/logging/serviceLog.ts';

const IN_THE_BROWSER = ['src/service/gather/GatherCard.vue', 'src/service/gather/gathering.ts'];

const CONSOLE = /\bconsole\s*\.\s*\w+/;
const A_STREAM = /\bprocess\s*\.\s*std(out|err)\b/;
const THE_TERMINAL_LOGGER = /import\s*\{[^}]*\blogger\b[^}]*\}\s*from\s*'~\/cli\/run\/logger'/;

const DOUBLES = 'src/service/testing/';

const naming = (pattern: RegExp): string[] =>
  sourcesOf('service')
    .filter(({ name, source }: SourceFile) => !name.startsWith(DOUBLES) && pattern.test(source))
    .map(({ name }) => name);

describe('what the service writes to its log', () => {
  it('is written through the service log, which is what writes one line of JSON a call', () => {
    expect(
      naming(A_STREAM),
      `Cloud Run reads a line of JSON as fields and anything else as an opaque string: write through \`log\` in ${THE_LOG}.`,
    ).toEqual([THE_LOG]);
    expect(
      naming(CONSOLE),
      `A console line on the server is a line nothing can query: write through \`log\` in ${THE_LOG}. The two allowed run in the viewer's tab, whose console is theirs.`,
    ).toEqual(IN_THE_BROWSER);
  });

  it("is never the command line's logger, which draws for a terminal and says what a server withholds", () => {
    expect(naming(THE_TERMINAL_LOGGER), `Import \`log\` from ${THE_LOG} instead.`).toEqual([]);
  });

  it.each([
    ['the terminal logger', THE_TERMINAL_LOGGER, "import { errorChain, logger } from '~/cli/run/logger';", true],
    ['its type alone', THE_TERMINAL_LOGGER, "import type { Logger } from '~/cli/run/logger';", false],
    ['a write to a stream', A_STREAM, 'process.stdout.write(line);', true],
  ])('finds %s', (_case, pattern, line, found) => {
    expect(pattern.test(line)).toBe(found);
  });
});

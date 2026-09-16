import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

// A processor hands its output to the sink the caller chose and takes a sibling's off `Gathered`,
// so a processor naming the filesystem has hard-coded one destination and works only for the
// callers that chose it. Counted rather than judged, as the rules beside this one count.

const FILESYSTEM = /['"](?:node:)?fs(?:\/promises)?['"]/;
const A_PROCESSOR = /\b(?:class|extends)\s+\w*ETLProcessor\b/;

const processors = () => sourcesOf('cli').filter(({ source }) => A_PROCESSOR.test(source));

describe('a processor', () => {
  it('names the filesystem nowhere, so where a gather writes stays the caller’s to choose', () => {
    expect(
      processors()
        .filter(({ source }) => FILESYSTEM.test(source))
        .map(({ name }) => name),
    ).toEqual([]);
  });

  // The rule above passes on an empty list, so a detector matching no processor is green forever.
  it('read the base class and every processor beneath it to say so', () => {
    const read = processors().map(({ name }) => name);

    expect(read).toContain('src/cli/etl_processor.ts');
    expect(read).toContain('src/cli/network_graph/network_graph_etl.ts');
    expect(read).toContain('src/cli/user_info/user_details_etl.ts');
    expect(read.length).toBeGreaterThan(8);
  });

  it.each([
    ['a read', "import { readFile } from 'node:fs/promises';", true],
    ['a write', "import { writeFile } from 'node:fs/promises';", true],
    ['one reached without the node: prefix', "import { readFile } from 'fs/promises';", true],
    ['one reached through a namespace', "import fs from 'node:fs';", true],
    ['a module of our own called fs', "import { read } from './fs';", false],
    ['the sink, which is what replaced it', "import type { Sink } from './sink';", false],
  ])('is found to reach the filesystem by %s: %s', (_case, line, expected) => {
    expect(FILESYSTEM.test(line)).toBe(expected);
  });
});

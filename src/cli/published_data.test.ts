import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, expectTypeOf, it } from 'vitest';
import type { z } from 'zod';
import { sourcesOf } from '~/rules/tree';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import {
  privateNetWorkGraphMRSchema,
  privateNetworkGraphEpicSchema,
  privateNetworkGraphIssueSchema,
  publicNetworkGraphEpicSchema,
  publicNetworkGraphIssueSchema,
  publicNetworkGraphMRSchema,
} from '~/shared/networkGraphSchema';
import astroConfig from '../../astro.config';
import { privateEpicSchema, publicEpicSchema } from './epics/epics_etl';
import { buildFixtures } from './fixtures/builders';
import { buildWorld } from './fixtures/world';
import { type issuesSchema, privateIssueSchema, publicIssueSchema } from './issues/issue_etl';
import { privateMergeRequestSchema, publicMergeRequestSchema } from './merge_request/merge_request_etl';
import {
  checkPublishedData,
  describePublishedDataFailures,
  fromDirectory,
  fromReport,
  PUBLISHED_DATA_DIR,
  PUBLISHED_FILES,
  PUBLISHED_SCHEMAS,
  type PublishedData,
  type PublishedDataFailure,
  type PublishedDataParse,
  type PublishedFile,
  type PublishedSource,
  readPublishedData,
} from './published_data';

// Built here, not read from output: a suite reading generated output passes only on a developer's machine.
const corpus = buildFixtures(
  buildWorld({
    year: 2026,
    username: 'rebased-demo',
    instanceUrl: 'https://gitlab.com',
    capabilities: EVERY_CAPABILITY,
    seed: 20261201,
  }),
);

let workDir = '';

type Bag = Record<string, unknown>;

const STRAY = 'strayFieldZZQQ';

/** Not every record carries every list, so the first record is not always one with an entry. */
const firstEntry = (records: unknown, key: string): Bag => {
  const entry = (records as Bag[]).flatMap((record) => record[key] as Bag[])[0];
  if (!entry) throw new Error(`the corpus has no ${key} entry to inject into`);
  return entry;
};

const load = (file: PublishedFile): Record<string, unknown> =>
  JSON.parse(JSON.stringify(corpus[file])) as Record<string, unknown>;

/** Writes the corpus with one edit applied, and returns the parse the build would get from it. */
const parseWith = async (file: PublishedFile, edit: (data: Record<string, unknown>) => void, into = workDir) => {
  for (const name of PUBLISHED_FILES) {
    const data = load(name);
    if (name === file) edit(data);
    await writeFile(join(into, `${name}.json`), JSON.stringify(data, null, 2));
  }
  return checkPublishedData(fromDirectory(into));
};

const failuresOf = (parse: PublishedDataParse): PublishedDataFailure[] => (parse.success ? [] : parse.failures);

// The working directory is what makes the default assertable: one pointed elsewhere passes every other test.
const inSandbox = async (populate: (dataDir: string) => Promise<void>, assert: () => Promise<void>) => {
  const cwd = process.cwd();
  const sandbox = mkdtempSync(join(tmpdir(), 'rebased-gate-'));
  const dataDir = join(sandbox, PUBLISHED_DATA_DIR);
  mkdirSync(dataDir, { recursive: true });
  await populate(dataDir);

  try {
    process.chdir(sandbox);
    await assert();
  } finally {
    process.chdir(cwd);
    rmSync(sandbox, { recursive: true, force: true });
  }
};

/** Writes the corpus with one edit applied, and reports what the build would say about it. */
const checkWith = async (file: PublishedFile, edit: (data: Record<string, unknown>) => void, into = workDir) =>
  failuresOf(await parseWith(file, edit, into));

beforeAll(async () => {
  workDir = mkdtempSync(join(tmpdir(), 'rebased-published-'));
  for (const name of PUBLISHED_FILES) {
    await writeFile(join(workDir, `${name}.json`), JSON.stringify(load(name), null, 2));
  }
});

afterAll(() => {
  if (workDir) rmSync(workDir, { recursive: true, force: true });
});

describe('checkPublishedData', () => {
  it('passes a clean CLI output', async () => {
    expect(await checkWith('issues', () => {})).toEqual([]);
  });

  it('rejects a field the schemas no longer declare', async () => {
    const failures = await checkWith('issues', (data) => {
      const issues = data.publicIssues as Record<string, unknown>[];
      issues[0].description = 'a since-deleted field';
    });

    expect(failures).toEqual([{ file: 'issues', problems: ['publicIssues.[].description'] }]);
  });

  it('rejects a required field the output is missing', async () => {
    const failures = await checkWith('authored_merge_requests', (data) => {
      const mrs = data.privateMergeRequests as Record<string, unknown>[];
      delete mrs[0].commitCount;
      delete mrs[0].pipelineCount;
    });

    expect(failures).toEqual([
      {
        file: 'authored_merge_requests',
        problems: ['privateMergeRequests.[].commitCount', 'privateMergeRequests.[].pipelineCount'],
      },
    ]);
  });

  // Reading an empty path as "not an object" would report a well-formed file as a malformed one.
  it('names a stray key at the root of a file rather than calling the file malformed', async () => {
    const failures = await checkWith('run_capabilities', (data) => {
      data.issueLabels = true;
    });

    expect(failures).toEqual([{ file: 'run_capabilities', problems: ['issueLabels'] }]);
  });

  it('names the type, not the contents, when the file is not an object at all', async () => {
    await writeFile(join(workDir, 'user_info.json'), JSON.stringify(['a-project-path']));
    const failures = failuresOf(await checkPublishedData(fromDirectory(workDir)));

    expect(failures).toContainEqual({ file: 'user_info', problems: ['not an object, but array'] });
  });

  it('reports an unreadable file and unparseable JSON without guessing at their contents', async () => {
    await writeFile(join(workDir, 'user_info.json'), '{ not json');
    expect(failuresOf(await checkPublishedData(fromDirectory(workDir)))).toContainEqual({
      file: 'user_info',
      problems: ['is not valid JSON'],
    });

    rmSync(join(workDir, 'user_info.json'));
    expect(failuresOf(await checkPublishedData(fromDirectory(workDir)))).toContainEqual({
      file: 'user_info',
      problems: ['could not be read'],
    });
  });

  // The message goes to a public CI job log, so a failure names the field and never what was in it.
  it('echoes no value from the file it rejected', async () => {
    const secret = 'acme-confidential-acquisition-q4';
    const failures = await checkWith('issues', (data) => {
      const issues = data.privateIssues as Record<string, unknown>[];
      issues[0].title = secret;
      issues[0].milestone = secret;
    });

    const message = describePublishedDataFailures(failures, fromDirectory(workDir));
    expect(message).not.toContain(secret);
    expect(message).toContain('privateIssues.[].title');
    expect(message).toContain('privateIssues.[].milestone');
  });

  // Reporting one path per record would make the log's size a function of the subject's activity.
  it('reports one path however many records carry the same defect', async () => {
    const failures = await checkWith('issues', (data) => {
      for (const issue of data.publicIssues as Record<string, unknown>[]) {
        issue.description = 'a since-deleted field';
      }
    });

    expect(failures).toEqual([{ file: 'issues', problems: ['publicIssues.[].description'] }]);
  });

  it('caps the paths it lists so a wholly foreign file cannot flood the log', async () => {
    const failures = await checkWith('issues', (data) => {
      const issues = data.publicIssues as Record<string, unknown>[];
      for (let n = 0; n < 20; n++) issues[0][`strayField${n}`] = n;
    });

    expect(failures[0].problems).toHaveLength(6);
    expect(failures[0].problems.at(-1)).toBe('...and 15 more');
  });

  // The CLI cannot write a stray key; a stale, partial or edited file can, and the pages import it raw.
  it.each([
    ['issues', STRAY, (data: Bag) => data],
    ['user_info', STRAY, (data: Bag) => data],
    ['user_details', `users.[].${STRAY}`, (data: Bag) => (data.users as Bag[])[0]],
    ['user_details', `users.[].starredProjects.[].${STRAY}`, (data: Bag) => firstEntry(data.users, 'starredProjects')],
    [
      'issues',
      `publicIssues.[].commentCounts.[].${STRAY}`,
      (data: Bag) => firstEntry(data.publicIssues, 'commentCounts'),
    ],
    [
      'authored_merge_requests',
      `privateMergeRequests.[].pipelineStatusCounts.[].${STRAY}`,
      (data: Bag) => firstEntry(data.privateMergeRequests, 'pipelineStatusCounts'),
    ],
  ])('rejects a stray key in %s.json at %s', async (file, path, pick) => {
    const failures = await checkWith(file as PublishedFile, (data) => {
      pick(data)[STRAY] = 'published';
    });

    expect(failures).toEqual([{ file, problems: [path] }]);
  });
});

// The gate parses every file already, so what it returns costs no second read and no cast over bytes.
describe('the parse checkPublishedData returns', () => {
  const parsedWith = async (
    file: PublishedFile,
    edit: (data: Record<string, unknown>) => void,
  ): Promise<PublishedData> => {
    const parse = await parseWith(file, edit);
    if (!parse.success) throw new Error(describePublishedDataFailures(parse.failures, fromDirectory(workDir)));
    return parse.data;
  };

  it('carries every published file', async () => {
    expect(Object.keys(await parsedWith('issues', () => {})).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('is the value the schema produced, not the bytes the file held', async () => {
    const stray = (data: Record<string, unknown>) => {
      firstEntry(data.publicMergeRequests, 'diffStats')[STRAY] = 'published';
    };
    const data = await parsedWith('authored_merge_requests', stray);

    // The one position the schemas leave open: a caller handed the raw bytes would carry it into a page.
    expect(await readFile(join(workDir, 'authored_merge_requests.json'), 'utf8')).toContain(STRAY);
    expect(JSON.stringify(data.authored_merge_requests)).not.toContain(STRAY);
  });

  it('types each file as its own schema, over exactly the published files', async () => {
    const data = await parsedWith('issues', () => {});

    expectTypeOf(data.issues).toEqualTypeOf<z.infer<typeof issuesSchema>>();
    expectTypeOf<keyof PublishedData>().toEqualTypeOf<PublishedFile>();
  });

  it('is withheld when a file does not parse, so no caller reads a half-checked set', async () => {
    const parse = await parseWith('issues', (data) => {
      (data.publicIssues as Record<string, unknown>[])[0].description = 'a since-deleted field';
    });

    expect(parse.success).toBe(false);
    expect(parse).not.toHaveProperty('data');
  });
});

// A page has no way to report a failure: its frontmatter runs inside the build the gate is there to stop.
describe('readPublishedData', () => {
  it('hands back every published file, parsed', async () => {
    await parseWith('issues', () => {});
    const data = await readPublishedData(fromDirectory(workDir));

    expect(Object.keys(data).sort()).toEqual([...PUBLISHED_FILES].sort());
    expectTypeOf(data.issues).toEqualTypeOf<z.infer<typeof issuesSchema>>();
  });

  // The same wording, not merely a failure: there is one message for the gate and for a page.
  it('fails with the diagnostic the gate fails with, naming the file', async () => {
    const parse = await parseWith('user_info', (data) => {
      data.somethingTheSchemaNeverDeclared = true;
    });

    await expect(readPublishedData(fromDirectory(workDir))).rejects.toThrow(
      describePublishedDataFailures(failuresOf(parse), fromDirectory(workDir)),
    );
  });

  // A page passes no path, so the default is the whole of what points it at the data.
  it('defaults to the directory the gate checks', async () => {
    await inSandbox(
      async (dataDir) => {
        await checkWith('issues', () => {}, dataDir);
      },
      async () => {
        expect(Object.keys(await readPublishedData()).sort()).toEqual([...PUBLISHED_FILES].sort());
      },
    );
  });
});

// A report that was stored rather than written to a directory arrives whole, as one value with a
// member per file. It goes through the gate above rather than beside it: a second reader is a
// second answer to what may be published, and the one that is wrong is the one nobody is looking at.
describe('a report held whole', () => {
  const held = (edit: (report: Record<string, unknown>) => void = () => {}): PublishedSource => {
    const report = JSON.parse(JSON.stringify(corpus)) as Record<string, unknown>;
    edit(report);
    return fromReport(report, 'the stored report for @rebased-demo 2026');
  };

  it('parses to the same files a directory of them does', async () => {
    expect(Object.keys(await readPublishedData(held())).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('is the value the schema produced, not what was stored', async () => {
    const data = await readPublishedData(
      held((report) => {
        firstEntry((report.authored_merge_requests as Bag).publicMergeRequests, 'diffStats')[STRAY] = 'published';
      }),
    );

    expect(JSON.stringify(data.authored_merge_requests)).not.toContain(STRAY);
  });

  it.each([
    ['a member it does not hold', (report: Bag) => delete report.user_info, 'is not in the report'],
    ['one no schema accepts', (report: Bag) => (report.user_info = ['a-project-path']), 'not an object, but array'],
  ])('rejects %s', async (_case, edit, problem) => {
    const parse = await checkPublishedData(held(edit));

    expect(failuresOf(parse)).toEqual([{ file: 'user_info', problems: [problem] }]);
  });

  // A store holds many, so a failure that named only the file would leave the subject of it unsaid.
  it('is named in the failure by where it came from, there being more than one of them', async () => {
    const source = held((report) => delete report.user_info);

    await expect(readPublishedData(source)).rejects.toThrow(source.at);
  });

  // Re-running the CLI rewrites the directory and leaves the stored report exactly as it was, so
  // the two sets of files are not fixed by the same thing and are not told to be.
  it('says to load it again, which the directory the CLI rewrites is not told to do', async () => {
    const source = held((report) => delete report.user_info);

    await expect(readPublishedData(source)).rejects.toThrow('into the store again');
    expect(fromDirectory('tmp/published').remedy).not.toContain('store');
  });

  // A report stored as something other than nine members reads as nine absent ones rather than
  // throwing somewhere with no file named.
  it.each([
    ['null', null],
    ['an array', []],
    ['a string', 'the report'],
  ])('reads %s as a report holding none of them', async (_case, stored) => {
    const parse = await checkPublishedData(fromReport(stored, 'a stored report'));

    expect(
      failuresOf(parse)
        .map(({ file }) => file)
        .sort(),
    ).toEqual([...PUBLISHED_FILES].sort());
  });
});

interface ZodNode {
  _zod: { def: ZodDef };
}

interface ZodDef {
  type: string;
  shape?: Record<string, ZodNode>;
  catchall?: ZodNode;
  element?: ZodNode;
  innerType?: ZodNode;
  in?: ZodNode;
  options?: ZodNode[];
}

// Throws on a combinator it cannot walk: a walk that skips in silence reports what it never looked at as clean.
const permissiveObjectPaths = (): string[] => {
  const found: string[] = [];
  const walk = (node: ZodNode, path: string): void => {
    const def = node._zod.def;
    switch (def.type) {
      case 'object': {
        if (def.catchall?._zod.def.type !== 'never') found.push(path);
        for (const [key, value] of Object.entries(def.shape ?? {})) walk(value, `${path}.${key}`);
        break;
      }
      case 'array':
        walk(def.element as ZodNode, `${path}.[]`);
        break;
      case 'optional':
      case 'nullable':
        walk(def.innerType as ZodNode, path);
        break;
      case 'pipe':
        walk(def.in as ZodNode, path);
        break;
      case 'union':
        for (const option of def.options ?? []) walk(option, path);
        break;
      case 'boolean':
      case 'literal':
      case 'number':
      case 'string':
        break;
      default:
        throw new Error(`this walk does not know a zod ${def.type}, so it cannot report on what is under one`);
    }
  };

  for (const file of PUBLISHED_FILES) walk(PUBLISHED_SCHEMAS[file] as unknown as ZodNode, file);
  return [...new Set(found)].sort();
};

/**
 * Read off the templates rather than off the constant: which files the schemas cover is settled by
 * PublishedData at compile time, but nothing about a type says a template took that route. This is
 * the half of that route a page has to take; `src/rules/published_data_imports.test.ts` holds the
 * other, that no source file imports a published file and infers a type from the bytes on disk
 * instead.
 */
describe('the route from a published file into a template', () => {
  it('is taken by every page, so a page renders what a schema parsed or nothing', () => {
    const pages = sourcesOf('pages').filter(({ name }) => name.endsWith('.astro'));

    expect(pages.length).toBeGreaterThan(0);
    expect(pages.filter(({ source }) => !source.includes('readPublishedData(')).map(({ name }) => name)).toEqual([]);
  });
});

describe('PUBLISHED_SCHEMAS', () => {
  // A root .refine() would raise a pathless failure over a well-formed object, and read as malformed.
  it('has no schema carrying a root-level check, which the root wording assumes', () => {
    for (const file of PUBLISHED_FILES) {
      const def = (PUBLISHED_SCHEMAS[file] as unknown as { _zod: { def: { type: string; checks?: unknown[] } } })._zod
        .def;
      expect({ file, type: def.type, rootChecks: def.checks?.length ?? 0 }).toEqual({
        file,
        type: 'object',
        rootChecks: 0,
      });
    }
  });

  /**
   * A nested object added without .strict() accepts an undeclared key at a level no other test here
   * reaches, and nothing else would say so. The one exception is a ruling: a diffStats element is
   * emitted by value off the GraphQL response, so refusing an unrecognised key there would rest on
   * the server rather than on us, and would fail a run on an instance nobody has tested.
   */
  it('declares every key it accepts, everywhere but the one position ruled out', () => {
    expect(permissiveObjectPaths()).toEqual([
      'assigned_merge_requests.publicMergeRequests.[].diffStats.[]',
      'authored_merge_requests.publicMergeRequests.[].diffStats.[]',
      'reviewed_merge_requests.publicMergeRequests.[].diffStats.[]',
    ]);
  });

  // Anything the JSON round trip changes is a file the build rejects through no fault of the fork's.
  it('accepts its own output back across a JSON round trip', () => {
    for (const file of PUBLISHED_FILES) {
      const inMemory = PUBLISHED_SCHEMAS[file].parse(corpus[file]);
      expect(PUBLISHED_SCHEMAS[file].safeParse(JSON.parse(JSON.stringify(inMemory))).success).toBe(true);
    }
  });
});

// No job renders a page from a fork's real data, so the wiring is asserted here or nowhere.
describe('the build gate', () => {
  const gate = () => {
    const integration = (astroConfig.integrations ?? []).find(
      (candidate): candidate is { name: string; hooks: { 'astro:build:start': () => Promise<void> } } =>
        typeof candidate === 'object' &&
        candidate !== null &&
        'name' in candidate &&
        candidate.name === 'published-data',
    );
    if (!integration) throw new Error('astro.config.ts has no published-data integration');
    return integration;
  };

  it('is registered on the build, not merely defined', () => {
    expect(gate().hooks['astro:build:start']).toBeTypeOf('function');
  });

  it('stops the build on the directory the pages actually import from', async () => {
    await inSandbox(
      async (dataDir) => {
        await checkWith('issues', () => {}, dataDir);
        writeFileSync(join(dataDir, 'user_info.json'), '{ "nothing": "the schema declares" }');
      },
      async () => {
        await expect(gate().hooks['astro:build:start']()).rejects.toThrow(/user_info\.json/);
      },
    );
  });

  it('lets a clean directory through', async () => {
    await inSandbox(
      async (dataDir) => {
        await checkWith('issues', () => {}, dataDir);
      },
      async () => {
        await expect(gate().hooks['astro:build:start']()).resolves.toBeUndefined();
      },
    );
  });
});

// Strictness says nothing about a field declared on purpose: `epicTitle` on the public issue schema passes.
interface RecordPair {
  kind: string;
  open: z.ZodObject;
  redacted: z.ZodObject;
}

const RECORD_PAIRS: RecordPair[] = [
  { kind: 'issue', open: publicIssueSchema, redacted: privateIssueSchema },
  { kind: 'epic', open: publicEpicSchema, redacted: privateEpicSchema },
  { kind: 'merge request', open: publicMergeRequestSchema, redacted: privateMergeRequestSchema },
  { kind: 'graph issue node', open: publicNetworkGraphIssueSchema, redacted: privateNetworkGraphIssueSchema },
  { kind: 'graph epic node', open: publicNetworkGraphEpicSchema, redacted: privateNetworkGraphEpicSchema },
  { kind: 'graph merge request node', open: publicNetworkGraphMRSchema, redacted: privateNetWorkGraphMRSchema },
];

/** What a public record of this kind publishes and a redacted one does not declare at all. */
const withheldFrom = ({ open, redacted }: RecordPair): string[] =>
  Object.keys(open.shape).filter((name) => !(name in redacted.shape));

const publishedBeyondRedaction = (): string[] => [...new Set(RECORD_PAIRS.flatMap(withheldFrom))].sort();

/** Every object the corpus holds, at any depth: the search space for a record a schema accepts. */
const everyObject = (value: unknown): Bag[] => {
  if (Array.isArray(value)) return value.flatMap(everyObject);
  if (value !== null && typeof value === 'object') return [value as Bag, ...Object.values(value).flatMap(everyObject)];
  return [];
};

const CORPUS_RECORDS = PUBLISHED_FILES.flatMap((file) => everyObject(corpus[file]));

// Read off a run's own output, so a shape no run produces cannot stand in for one a run does.
const aRedactedRecord = ({ kind, redacted }: RecordPair): Bag => {
  const found = CORPUS_RECORDS.find((candidate) => redacted.safeParse(candidate).success);
  if (!found) throw new Error(`the corpus holds no redacted ${kind} to assert over`);
  return found;
};

describe('the published record surface', () => {
  it('says about a public record only what redaction already withholds from a private one', () => {
    expect(publishedBeyondRedaction()).toEqual([
      'ancestors',
      'assigneeUsernames',
      'authorUsername',
      'commentCounts',
      'commitCounts',
      'confidential',
      'diffStats',
      'epicId',
      'fileTypeCounts',
      'groupFullPath',
      'id',
      'iid',
      'labels',
      'linkedIssueIds',
      'mrType',
      'participantUsernames',
      'projectFullPath',
      'projectGroupFullPath',
      'projectName',
      'projectVisibility',
      'reviewerUsernames',
      'title',
      'webUrl',
    ]);
  });

  // Each field is merged onto a record the redacted schema accepts, so a rejection is the field's own doing.
  it.each(RECORD_PAIRS.map((pair) => [pair.kind, pair] as const))(
    'rejects a redacted %s carrying what a public one publishes',
    (_kind, pair) => {
      const known = aRedactedRecord(pair);

      for (const name of withheldFrom(pair)) {
        const result = pair.redacted.safeParse({ ...known, [name]: 'published' });
        expect(result.success, `expected ${name} to be rejected`).toBe(false);
      }
    },
  );

  // A derivation that returned nothing would satisfy the list above, and the rejection, for every pair.
  it('reads the pairs it claims to compare', () => {
    expect(publishedBeyondRedaction()).toContain('title');
    expect(RECORD_PAIRS).toHaveLength(6);
    expect(RECORD_PAIRS.filter((pair) => withheldFrom(pair).length === 0)).toEqual([]);
  });
});

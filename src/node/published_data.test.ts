import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import astroConfig from '../../astro.config';
import { EVERY_CAPABILITY } from '../shared/capabilities';
import { buildFixtures } from './fixtures/builders';
import { buildWorld } from './fixtures/world';
import {
  checkPublishedData,
  describePublishedDataFailures,
  PUBLISHED_DATA_DIR,
  PUBLISHED_FILES,
  PUBLISHED_SCHEMAS,
  type PublishedFile,
} from './published_data';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

// Built here rather than read from tmp/, which unit-tests runs too early to have. A suite that
// reads generated output passes on a developer's machine for reasons CI does not have.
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

const load = (file: PublishedFile): Record<string, unknown> =>
  JSON.parse(JSON.stringify(corpus[file])) as Record<string, unknown>;

/** Writes the corpus with one edit applied, and reports what the build would say about it. */
const checkWith = async (file: PublishedFile, edit: (data: Record<string, unknown>) => void, into = workDir) => {
  for (const name of PUBLISHED_FILES) {
    const data = load(name);
    if (name === file) edit(data);
    await writeFile(join(into, `${name}.json`), JSON.stringify(data, null, 2));
  }
  return checkPublishedData(into);
};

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
      delete mrs[0].commentCount;
      delete mrs[0].commitCount;
    });

    expect(failures).toEqual([
      {
        file: 'authored_merge_requests',
        problems: ['privateMergeRequests.[].commentCount', 'privateMergeRequests.[].commitCount'],
      },
    ]);
  });

  // instance_capabilities is strict at its root, so this fails with no path at all. Reading an empty
  // path as "not an object" would report a well-formed file as a malformed one.
  it('names a stray key at the root of a file rather than calling the file malformed', async () => {
    const failures = await checkWith('instance_capabilities', (data) => {
      data.issueLabels = true;
    });

    expect(failures).toEqual([{ file: 'instance_capabilities', problems: ['issueLabels'] }]);
  });

  it('names the type, not the contents, when the file is not an object at all', async () => {
    await writeFile(join(workDir, 'user_info.json'), JSON.stringify(['a-project-path']));
    const failures = await checkPublishedData(workDir);

    expect(failures).toContainEqual({ file: 'user_info', problems: ['not an object, but array'] });
  });

  it('reports an unreadable file and unparseable JSON without guessing at their contents', async () => {
    await writeFile(join(workDir, 'user_info.json'), '{ not json');
    expect(await checkPublishedData(workDir)).toContainEqual({ file: 'user_info', problems: ['is not valid JSON'] });

    rmSync(join(workDir, 'user_info.json'));
    expect(await checkPublishedData(workDir)).toContainEqual({ file: 'user_info', problems: ['could not be read'] });
  });

  // The data that fails this parse is the data we decided not to publish, and the message goes to
  // a public CI job log, so the failure must name the field and never carry what was in it.
  it('echoes no value from the file it rejected', async () => {
    const secret = 'acme-confidential-acquisition-q4';
    const failures = await checkWith('issues', (data) => {
      const issues = data.privateIssues as Record<string, unknown>[];
      issues[0].title = secret;
      issues[0].milestone = secret;
    });

    const message = describePublishedDataFailures(failures);
    expect(message).not.toContain(secret);
    expect(message).toContain('privateIssues.[].title');
    expect(message).toContain('privateIssues.[].milestone');
  });

  // A stale file fails on every record it holds. Reporting one path per record would make the
  // log's size a function of the subject's activity.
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

  // The records are strict and the objects holding them are not, so the gate sees a field added to
  // a record and not one added beside them. Every drift this has caught was record-level; tightening
  // the outer objects would change what the CLI itself accepts, which is not this gate's business.
  it('does not see a stray key beside the records, and that is the limit of it', async () => {
    const failures = await checkWith('issues', (data) => {
      data.strayTopLevelKey = 'passes';
    });

    expect(failures).toEqual([]);
  });
});

describe('PUBLISHED_SCHEMAS', () => {
  // Read off the pages rather than off the constant, so the directory the gate checks is pinned to
  // the one the site reads. A test that derives both from PUBLISHED_DATA_DIR moves with it.
  it('covers every file the pages import, from the directory they import it from', async () => {
    const pages = join(repoRoot, 'src', 'pages');
    const sources = await Promise.all(
      ['code', 'impact', 'index', 'overview', 'social', 'stats'].map((page) =>
        readFile(join(pages, `${page}.astro`), 'utf8'),
      ),
    );
    const paths = sources.flatMap((source) =>
      [...source.matchAll(/from '([^']+\.json)'/g)].map((match) => match[1].split('/')),
    );

    expect(paths.length).toBeGreaterThan(0);
    expect([...new Set(paths.map((path) => path.at(-2)))]).toEqual([PUBLISHED_DATA_DIR]);

    const imported = new Set(paths.map((path) => path.at(-1)?.replace('.json', '')));
    expect([...imported].filter((file) => !PUBLISHED_FILES.includes(file as PublishedFile))).toEqual([]);
  });

  // A failure with no path is reported as the file not being an object, which is true of every root
  // failure an object schema can raise on its own. A root .refine() would raise one too, over a
  // perfectly well-formed object, and be reported as malformed. Nothing here has one; adding one
  // means teaching problemPaths the difference, and this is what says so.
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

  // The build parses what the CLI wrote, one process later. The CLI parses in memory and writes
  // JSON, so anything the round trip changes is a file the build would reject for no fault of the
  // fork's — the only way this gate can fail on data rather than on drift.
  it('accepts its own output back across a JSON round trip', () => {
    for (const file of PUBLISHED_FILES) {
      const inMemory = PUBLISHED_SCHEMAS[file].parse(corpus[file]);
      expect(PUBLISHED_SCHEMAS[file].safeParse(JSON.parse(JSON.stringify(inMemory))).success).toBe(true);
    }
  });
});

/**
 * Unit tests on the check pass just as well with the integration deleted from the config, and no
 * job renders a page from a fork's real data, so the wiring is asserted here or nowhere.
 */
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

  // Relative to the working directory, which is what makes the configured path assertable: a gate
  // pointed at some other directory passes here and would pass on a fork with nothing in it.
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

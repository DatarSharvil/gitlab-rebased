import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { fromReport } from '~/cli/published_data';
import { CORPUS_YEAR, publishedCorpus } from '~/cli/published_data_double';
import type { Store } from '../serving/store';
import { aStore } from '../testing/memoryStore';
import { loadReport, type Said } from './loading';

const YEAR = String(CORPUS_YEAR);
const THE_NAME = publishedCorpus.user_info.username;

const REPORT = fromReport(publishedCorpus, `the report for @${THE_NAME} ${YEAR}`);

let workDir = '';

beforeAll(() => {
  workDir = mkdtempSync(join(tmpdir(), 'loading-'));
});

afterAll(() => {
  rmSync(workDir, { recursive: true, force: true });
});

let written = 0;

/** A `.env` as the CLI writes one, under the keys it writes them under. */
const recording = (lines: Record<string, string>): string => {
  const file = join(workDir, `env-${++written}`);

  writeFileSync(file, Object.entries(lines).map(([key, value]) => `${key}=${value}\n`).join('')); // biome-ignore format: one line a line
  return file;
};

const A_RUN = {
  PUBLIC_GITLAB_INSTANCE_URL: 'https://gitlab.example.com',
  PUBLIC_GITLAB_YEAR: YEAR,
  PUBLIC_LAST_RUN_DATE: '2026-12-31T23:00:00.000Z',
  GITLAB_TOKEN_OWNER: 'subject',
};

const NO_ENV = join(tmpdir(), 'loading-no-such-file');

/** One store, handed over as the script hands one over, with a count of the times it was asked for. */
const opening = (over: Partial<Store> = {}) => {
  const store = aStore();
  const counted = { opened: 0, closed: 0 };

  return {
    store,
    counted,
    open: (): Store => {
      counted.opened += 1;

      return {
        ...store,
        ...over,
        close: async () => {
          counted.closed += 1;
        },
      };
    },
  };
};

const loading = async (said: Said) => {
  const { store, counted, open } = opening();
  const stored = await loadReport(said, REPORT, open);

  return { stored, counted, held: await store.find(THE_NAME, stored.year) };
};

const ON_THE_COMMAND_LINE = {
  year: '2025',
  instanceUrl: 'https://gitlab.other.com',
  gatheredAt: '2025-06-01T12:00:00.000Z',
  tokenOwner: 'other',
} as const;

describe('the report a load puts in the store', () => {
  it('is of the year the run recorded beside the files, and carries the provenance it recorded', async () => {
    const { held } = await loading({ env: recording(A_RUN) });

    expect(held?.year).toBe(YEAR);
    expect(held?.provenance).toEqual({
      instanceUrl: 'https://gitlab.example.com',
      gatheredAt: '2026-12-31T23:00:00.000Z',
      tokenOwner: 'subject',
    });
  });

  it('is gathered at the instant the store can order by, not the spelling the file used', async () => {
    const env = recording({ ...A_RUN, PUBLIC_LAST_RUN_DATE: 'Thu, 31 Dec 2026 23:00:00 GMT' });

    expect((await loading({ env })).held?.provenance.gatheredAt).toBe('2026-12-31T23:00:00.000Z');
  });
});

describe('a field the command line and the .env both speak for', () => {
  it('is the command line’s, the flag standing in for what the file recorded', async () => {
    const { stored } = await loading({ env: recording(A_RUN), ...ON_THE_COMMAND_LINE });

    expect(stored.year).toBe(ON_THE_COMMAND_LINE.year);
    expect(stored.provenance).toEqual({
      instanceUrl: ON_THE_COMMAND_LINE.instanceUrl,
      gatheredAt: ON_THE_COMMAND_LINE.gatheredAt,
      tokenOwner: ON_THE_COMMAND_LINE.tokenOwner,
    });
  });
});

describe('a load with no .env beside the files', () => {
  it('reads as a run that recorded nothing rather than as a failure', async () => {
    const { held } = await loading({ env: NO_ENV, ...ON_THE_COMMAND_LINE });

    expect(held?.year).toBe(ON_THE_COMMAND_LINE.year);
  });

  it('names every field neither source says, and says which file was looked in', async () => {
    await expect(loading({ env: NO_ENV })).rejects.toThrow(
      `No year, instanceUrl, gatheredAt, tokenOwner for this report: ${NO_ENV} does not say it, and neither did the command line.`,
    );
  });
});

describe('the store a load is given', () => {
  it('is opened once the report is in hand, and closed once the row is in it', async () => {
    const { counted } = await loading({ env: recording(A_RUN) });

    expect(counted).toEqual({ opened: 1, closed: 1 });
  });

  it('is not opened at all for a report the load refuses, there being nothing to put in it', async () => {
    const said = opening();
    const read = opening();
    const NO_FILES = fromReport({}, 'a directory holding none of them');

    await expect(loadReport({ env: NO_ENV }, REPORT, said.open)).rejects.toThrow('No year');
    await expect(loadReport({ env: recording(A_RUN) }, NO_FILES, read.open)).rejects.toThrow(NO_FILES.at);
    expect([said.counted.opened, read.counted.opened]).toEqual([0, 0]);
  });

  it('is closed even where the row would not go in, a connection outliving the script being the worse end', async () => {
    const { counted, open } = opening({ save: () => Promise.reject(new Error('the column would not take it')) });

    await expect(loadReport({ env: recording(A_RUN) }, REPORT, open)).rejects.toThrow('would not take it');
    expect(counted.closed).toBe(1);
  });
});

describe('a .env that could not be read for some other reason', () => {
  it('fails rather than read as a run that recorded nothing', async () => {
    await expect(loading({ env: workDir })).rejects.toThrow(/EISDIR|EACCES/);
  });
});

describe('a run recorded in a spelling nothing can read', () => {
  it.each([
    ['a time', { PUBLIC_LAST_RUN_DATE: 'the other day' }, 'No gatheredAt'],
    ['a token owner', { GITLAB_TOKEN_OWNER: 'the-subject' }, 'No tokenOwner'],
  ])('leaves %s unsaid, which is a field the load refuses to guess', async (_case, edit, named) => {
    await expect(loading({ env: recording({ ...A_RUN, ...edit }) })).rejects.toThrow(named);
  });
});

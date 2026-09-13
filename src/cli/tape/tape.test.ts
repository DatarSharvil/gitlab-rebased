import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { GitLabApiClient, type GitLabTransport } from '../client';
import { gather, type RunCost } from '../gather';
import { Logger } from '../logger';
import { PUBLISHED_FILES } from '../published_data';
import { ApiRequestError, requestFailure } from '../request_failure';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '../testing/gitlab_double';
import { clientErrorFrom, partialResolutionResponse } from '../testing/graphql_responses';
import { WORLD } from '../testing/world';
import {
  assertRecordable,
  CHECKOUT,
  readTape,
  recordingWarning,
  replaying,
  TAPES_DIR,
  type Tape,
  type TapedRun,
  TapeRecorder,
  tapeFor,
  writeTape,
} from './tape';

class SilentLogger extends Logger {
  override info(): void {}
  override success(): void {}
  override warning(): void {}
  override error(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}
}

const SIGNAL = new AbortController().signal;

const RUN: TapedRun = { instanceUrl: WORLD.instanceUrl, username: WORLD.username, year: WORLD.year };

const QUERY = 'query Issues($after: String) { issues { nodes { id } } }';
const USER_ROUTE = `${WORLD.instanceUrl}/api/v4/user`;

const unused = () => Promise.reject(new Error('no call expected'));

/** A transport that answers from a script, so what the recording took is fixed by the test. */
const answering = (answers: Record<string, unknown>): GitLabTransport => ({
  gql: <T>(_query: string, variables: Record<string, unknown>): Promise<T> =>
    Promise.resolve(answers[String(variables.after)] as T),
  rest: <T>(url: string): Promise<T> => Promise.resolve(answers[url] as T),
});

const outside = () => mkdtemp(join(tmpdir(), 'rebased-tape-'));

describe('a recording', () => {
  it('replays every answer it took, over both halves of the transport', async () => {
    const recorder = new TapeRecorder();
    const recorded = recorder.recording(answering({ null: { nodes: ['one'] }, [USER_ROUTE]: { username: 'someone' } }));
    await recorded.gql(QUERY, { after: null }, SIGNAL);
    await recorded.rest(USER_ROUTE, SIGNAL);

    const replayed = replaying(recorder.tape(RUN));

    expect(await replayed.gql(QUERY, { after: null }, SIGNAL)).toEqual({ nodes: ['one'] });
    expect(await replayed.rest(USER_ROUTE, SIGNAL)).toEqual({ username: 'someone' });
  });

  /**
   * A walk asks the same question once per page, so the variables are the whole difference between
   * two requests — and the key order within them is not a difference at all. Keying on the written
   * form would make a replay depend on the order an object literal happened to be assembled in.
   */
  it('tells two requests apart by their variables, and not by the order the keys were written in', async () => {
    const recorder = new TapeRecorder();
    const recorded = recorder.recording(answering({ null: 'first page', cursor: 'second page' }));
    await recorded.gql(QUERY, { after: null, iids: ['3', '1'], first: 100 }, SIGNAL);
    await recorded.gql(QUERY, { after: 'cursor', iids: ['3', '1'], first: 100 }, SIGNAL);

    const replayed = replaying(recorder.tape(RUN));

    // A list is not a set of keys, so the order within one is a difference and stays one.
    expect(await replayed.gql(QUERY, { first: 100, iids: ['3', '1'], after: null }, SIGNAL)).toBe('first page');
    expect(await replayed.gql(QUERY, { first: 100, iids: ['3', '1'], after: 'cursor' }, SIGNAL)).toBe('second page');
    await expect(replayed.gql(QUERY, { first: 100, iids: ['1', '3'], after: null }, SIGNAL)).rejects.toThrow(
      /no answer/,
    );
  });

  /**
   * Half of what the gather decides, it decides from a refusal: a project it may not read is a
   * redaction, and a field an instance withholds is a capability it does not have. A tape that
   * replayed only the successes would replay a run nobody made.
   */
  it('replays a refusal as the same refusal, with the status and the detail the gather reads', async () => {
    const refused = new ApiRequestError('403 Forbidden — insufficient_granular_scope', {
      status: 403,
      retryAfterMs: 2000,
      graphQLErrors: [{ message: 'no such field', extensions: { code: 'undefinedField' } }],
    });
    const recorder = new TapeRecorder();
    const recorded = recorder.recording({ gql: () => Promise.reject(refused), rest: unused });
    await expect(recorded.gql(QUERY, {}, SIGNAL)).rejects.toThrow(refused);

    const replayed = replaying(recorder.tape(RUN));
    const thrown = await replayed.gql(QUERY, {}, SIGNAL).catch((error: unknown) => error);

    expect(thrown).toBeInstanceOf(ApiRequestError);
    expect(thrown).toMatchObject({
      message: refused.message,
      status: 403,
      retryAfterMs: 2000,
      graphQLErrors: refused.graphQLErrors,
    });
  });

  /**
   * The client sends a failed request again, so a request can be answered twice in one run. What
   * the run went on with is the answer it got last, and replaying the one it gave up on would
   * replay a failure that never decided anything.
   */
  it('keeps the answer the run went on with, when the same request was answered twice', async () => {
    const recorder = new TapeRecorder();
    let attempt = 0;
    const recorded = recorder.recording({
      gql: <T>(): Promise<T> => (attempt++ === 0 ? Promise.reject(new Error('reset')) : Promise.resolve('page' as T)),
      rest: unused,
    });
    await expect(recorded.gql(QUERY, {}, SIGNAL)).rejects.toThrow('reset');
    await recorded.gql(QUERY, {}, SIGNAL);

    expect(await replaying(recorder.tape(RUN)).gql(QUERY, {}, SIGNAL)).toBe('page');
  });

  it('says which run it is a recording of, so a replay asks the same questions', () => {
    expect(new TapeRecorder().tape(RUN).run).toEqual(RUN);
  });
});

describe('a request the tape never saw', () => {
  const empty = (): Tape => new TapeRecorder().tape(RUN);

  // The diagnosis and the fix in one: a tape is frozen, so the difference is in the gather.
  it('is refused with what changed and what to do about it', async () => {
    await expect(replaying(empty()).gql(QUERY, {}, SIGNAL)).rejects.toThrow(
      /tape has no answer for GQL \(Issues\).*frozen.*tape:record/s,
    );
    await expect(replaying(empty()).rest(USER_ROUTE, SIGNAL)).rejects.toThrow(/REST \/user/);
  });

  /**
   * Asked once, not five times. The client sends a failed request again when the failure is one a
   * second attempt could answer differently, and no tape ever will — so a stale tape has to refuse
   * in a way that says so, or every missing answer costs the retry budget before it is reported.
   */
  it('is asked for once, rather than retried against an answer that will never come', async () => {
    let asked = 0;
    const replayed = replaying(empty());
    const counted: GitLabTransport = {
      gql: (query, variables, signal) => {
        asked++;
        return replayed.gql(query, variables, signal);
      },
      rest: unused,
    };

    const client = new GitLabApiClient('no token', WORLD.instanceUrl, new SilentLogger(), counted);
    await expect(client.fetchGql(QUERY, {})).rejects.toThrow(/after 1 attempts/);
    expect(asked).toBe(1);
  });
});

describe('where a tape is kept', () => {
  it('is outside the checkout, out of reach of any staging command', () => {
    expect(relative(CHECKOUT, TAPES_DIR).startsWith('..')).toBe(true);
    expect(relative(CHECKOUT, tapeFor(RUN)).startsWith('..')).toBe(true);
  });

  it('is named for the instance, the account and the year it is a recording of', () => {
    expect(tapeFor(RUN)).toBe(join(TAPES_DIR, 'gitlab.example.com-test-user-2026.json'));
  });

  // The destination is settled before anything has tried to reach the instance, so an address the
  // run will go on to fail on still has to name a file rather than throw over the name of one.
  it('is named after an instance that is not an address at all', () => {
    expect(tapeFor({ ...RUN, instanceUrl: 'gitlab.example.com' })).toBe(tapeFor(RUN));
  });

  // The name is built from what the run was asked for, and a username or a host is somebody else's
  // string. A tape steered out of the tapes directory is a tape written somewhere nobody guarded.
  it('cannot be steered elsewhere by what it is named for', () => {
    const escaped = tapeFor({
      instanceUrl: 'https://gitlab.example.com/',
      username: '../../../etc/passwd',
      year: 2026,
    });

    expect(dirname(escaped)).toBe(TAPES_DIR);
  });

  it('refuses a destination inside the checkout, whatever was asked for', async () => {
    await expect(assertRecordable(join(CHECKOUT, 'src', 'cli', 'tape', 'oops.json'))).rejects.toThrow(/checkout/);
  });

  it('allows one outside it', async () => {
    const elsewhere = await outside();

    try {
      await expect(assertRecordable(join(elsewhere, 'a.json'))).resolves.toBeUndefined();
    } finally {
      await rm(elsewhere, { recursive: true, force: true });
    }
  });
});

describe('a tape on disk', () => {
  let elsewhere: string;

  beforeAll(async () => {
    elsewhere = await outside();
  });

  afterAll(async () => {
    await rm(elsewhere, { recursive: true, force: true });
  });

  it('survives the round trip through the file', async () => {
    const recorder = new TapeRecorder();
    const recorded = recorder.recording(answering({ null: { nodes: ['one'] }, [USER_ROUTE]: null }));
    await recorded.gql(QUERY, { after: null }, SIGNAL);
    await recorded.rest(USER_ROUTE, SIGNAL);
    const destination = join(elsewhere, 'round-trip.json');

    await writeTape(destination, recorder.tape(RUN));
    const replayed = replaying(await readTape(destination));

    expect(await replayed.gql(QUERY, { after: null }, SIGNAL)).toEqual({ nodes: ['one'] });
    expect(await replayed.rest(USER_ROUTE, SIGNAL)).toBeNull();
  });

  /**
   * A real refusal from gitlab.com whose error carries no `extensions` at all, which the GraphQL
   * spec permits and instances do send. It survives the round trip because `graphQLFailure` spreads
   * the absent one into `{}` before a refusal ever reaches a tape — so the tape requires the key
   * that the client guarantees, rather than the one the wire does.
   */
  it('replays a refusal whose error carried no extensions of its own', async () => {
    const refused = (await requestFailure({
      gql: clientErrorFrom(partialResolutionResponse('a board deck')),
    })) as ApiRequestError;
    expect(refused.graphQLErrors).toEqual([{ message: expect.stringContaining('does not exist'), extensions: {} }]);

    const recorder = new TapeRecorder();
    const recorded = recorder.recording({ gql: () => Promise.reject(refused), rest: unused });
    await expect(recorded.gql(QUERY, {}, SIGNAL)).rejects.toThrow(refused);
    const destination = join(elsewhere, 'no-extensions.json');
    await writeTape(destination, recorder.tape(RUN));

    const replayed = replaying(await readTape(destination));
    const thrown = await replayed.gql(QUERY, {}, SIGNAL).catch((error: unknown) => error);

    expect(thrown).toMatchObject({ message: refused.message, graphQLErrors: refused.graphQLErrors });
  });

  /**
   * The freeze, held by the filesystem rather than by anyone remembering it. Re-recording changes
   * the data underneath the comparison, so two figures either side of one are not two readings of
   * a change — and a command that overwrites silently is how that happens without anybody deciding.
   */
  it('is never recorded over, because that is what makes two readings comparable', async () => {
    const destination = join(elsewhere, 'frozen.json');
    await writeTape(destination, new TapeRecorder().tape(RUN));

    await expect(writeTape(destination, new TapeRecorder().tape(RUN))).rejects.toThrow(/frozen/);
    await expect(assertRecordable(destination)).rejects.toThrow(/frozen/);
  });

  // Anything at all, because the question is whether the destination is free. A recording killed
  // part way through leaves a file that is not a tape, and it is as much in the way as one is.
  it('is not recorded over something that is not a tape either', async () => {
    const occupied = join(elsewhere, 'occupied.json');
    await mkdir(occupied);

    await expect(assertRecordable(occupied)).rejects.toThrow(/Something is already at/);
  });

  // A recording of a real account on a machine other people log in to. Keeping it out of the
  // repository is the part a staging command could undo; this is the part the filesystem can.
  it('is readable only by the account that recorded it', async () => {
    const destination = join(elsewhere, 'private.json');

    await writeTape(destination, new TapeRecorder().tape(RUN));

    expect((await stat(destination)).mode & 0o777).toBe(0o600);
  });

  it('says what to run when there is no tape there', async () => {
    await expect(readTape(join(elsewhere, 'never-recorded.json'))).rejects.toThrow(/tape:record/);
  });

  // And says it only then. Something there and unreadable has a different fix, and a command that
  // answers every refusal the filesystem makes with `record one` sends somebody after the wrong one.
  it('passes on a refusal that is not a missing tape', async () => {
    const unreadable = join(elsewhere, 'a-directory.json');
    await mkdir(unreadable);
    const throughAFile = join(elsewhere, 'a-file.json', 'tape.json');
    await writeFile(join(elsewhere, 'a-file.json'), '');

    await expect(readTape(unreadable)).rejects.toThrow(/EISDIR/);
    await expect(assertRecordable(throughAFile)).rejects.toThrow(/ENOTDIR/);
  });

  it('refuses a file that is not a tape, rather than replaying half of one', async () => {
    const destination = join(elsewhere, 'not-a-tape.json');
    await writeFile(destination, JSON.stringify({ entries: [{ request: { gql: 'a string' } }] }));

    await expect(readTape(destination)).rejects.toThrow(/not a tape/);
  });

  // The shape a recording interrupted part way through its write leaves, and the one place the
  // freeze can hold a destination against the recording that would put it right.
  it('refuses a tape that was never finished, with the same answer', async () => {
    const destination = join(elsewhere, 'cut-short.json');
    await writeFile(destination, '{"recordedAt":"2026-01-01T00:00:00.000Z","entries":[{"req');

    await expect(readTape(destination)).rejects.toThrow(/not a tape/);
  });

  /**
   * And an entry carrying no answer at all, which is the one corruption that reads as valid: a
   * request that succeeded and returned nothing is what the gather takes for a field its instance
   * does not have, so a tape missing an answer would replay as an instance missing a feature.
   */
  it('refuses an entry that says what was asked and not what came back', async () => {
    const destination = join(elsewhere, 'no-answer.json');
    await writeFile(
      destination,
      JSON.stringify({
        recordedAt: '2026-01-01T00:00:00.000Z',
        run: RUN,
        entries: [{ request: { rest: USER_ROUTE } }],
      }),
    );

    await expect(readTape(destination)).rejects.toThrow(/not a tape/);
  });

  it('warns what a recording contains, and where it is going, before one is made', () => {
    const warning = recordingWarning(tapeFor(RUN)).join('\n');

    expect(warning).toMatch(/private/);
    expect(warning).toContain(tapeFor(RUN));
  });
});

/**
 * The whole point, end to end: one gather recorded, and the same gather replayed from the tape —
 * through the file, because a tape is a file and replaying one twice is what the freeze is for.
 * The double stands in for the network here, so the recording costs no credentials: what is proved
 * is that the tape carries the run, not that GitLab answers.
 */
describe('a recorded gather', () => {
  let recorded: Run;
  let replayed: Run;
  let again: Run;
  let scratch: string;
  let outputs: string[];

  interface Run {
    readonly published: Map<string, string>;
    readonly cost: RunCost;
  }

  const runWith = async (transport: GitLabTransport): Promise<Run> => {
    const outputPath = await mkdtemp(join(tmpdir(), 'rebased-tape-run-'));
    outputs.push(outputPath);
    const cost = await gather(transport, { ...RUN, outputPath }, new Logger());
    const written = (await readdir(outputPath)).sort();

    return {
      cost,
      published: new Map(
        await Promise.all(written.map(async (name) => [name, await readFile(join(outputPath, name), 'utf8')] as const)),
      ),
    };
  };

  beforeAll(async () => {
    outputs = [];
    scratch = await outside();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const recorder = new TapeRecorder();
    recorded = await runWith(recorder.recording(gitlabDouble(NOTHING_FOREIGN_IS_READABLE)));

    const tape = join(scratch, 'recorded.json');
    await writeTape(tape, recorder.tape(RUN));
    replayed = await runWith(replaying(await readTape(tape)));
    again = await runWith(replaying(await readTape(tape)));
  }, 60_000);

  afterAll(async () => {
    vi.restoreAllMocks();
    await Promise.all([scratch, ...outputs].map((held) => rm(held, { recursive: true, force: true })));
  });

  it('replays into the whole set of published files', () => {
    expect([...replayed.published.keys()]).toEqual(PUBLISHED_FILES.map((file) => `${file}.json`).sort());
  });

  it('replays into the same published bytes the recording published', () => {
    expect([...replayed.published]).toEqual([...recorded.published]);
  });

  it('publishes those same bytes again when the same tape is replayed a second time', () => {
    expect([...again.published]).toEqual([...replayed.published]);
  });

  // The other half of the same result, and the half a byte comparison cannot see: a replay that
  // asked for something twice would publish the same thing and cost twice as much to do it.
  it('asks the same questions of it, charged the same way', () => {
    expect(again.cost.requests).toEqual(replayed.cost.requests);
    expect(again.cost.totalRequests).toBe(replayed.cost.totalRequests);
    expect(replayed.cost.totalRequests).toBeGreaterThan(0);
  });
});

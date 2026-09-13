import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { GitLabTransport } from '../client';
import { ApiRequestError, requestLabel } from '../request_failure';

/** The run a tape is a recording of: what the gather was asked for, so a replay asks it again. */
const tapedRun = z.object({ instanceUrl: z.string(), username: z.string(), year: z.number() });

export type TapedRun = z.infer<typeof tapedRun>;

/**
 * A refusal, in the fields the gather reads one by: a status, a wait, and the server's own words.
 *
 * `extensions` is required although the GraphQL spec makes it optional and instances do omit it:
 * `graphQLFailure` spreads it into an object before a refusal reaches here, so an error that
 * carried none arrives carrying `{}`. Loosening it here fails `compile:cli` instead, because the
 * replay hands these back to `ApiRequestError` — which is what keeps this shape honest as that one
 * moves, rather than leaving a tape that records a detail no replay can give back.
 */
const tapedFailure = z.object({
  message: z.string(),
  status: z.number().optional(),
  retryAfterMs: z.number().optional(),
  graphQLErrors: z.array(z.object({ message: z.string(), extensions: z.record(z.string(), z.unknown()) })).optional(),
});

const tapedRequest = z.union([
  z.object({ gql: z.object({ query: z.string(), variables: z.record(z.string(), z.unknown()) }) }),
  z.object({ rest: z.string() }),
]);

/**
 * One request and what came back: a value, or a refusal. The two are separate keys rather than a
 * tagged union because a GraphQL answer is `unknown` — a shape that admits anything cannot also be
 * the thing that tells the two cases apart — so which of them an entry carries is checked instead.
 *
 * Checked, and not left to the reader: an entry carrying neither would replay as a request that
 * succeeded and returned nothing, which the gather reads as a field the instance does not have.
 */
const tapeEntry = z
  .object({
    request: tapedRequest,
    returned: z.unknown().optional(),
    threw: tapedFailure.optional(),
  })
  .refine((entry) => 'returned' in entry || 'threw' in entry, {
    error: 'an entry needs the answer its request was given, or the refusal it was given instead',
  });

const tapeShape = z.object({
  recordedAt: z.string(),
  run: tapedRun,
  entries: z.array(tapeEntry),
});

type TapedRequest = z.infer<typeof tapedRequest>;
export type Tape = z.infer<typeof tapeShape>;

/**
 * What two requests have to agree on to be the same request. Keyed on the document and the
 * variables rather than on the order they arrived in, because the gather issues ten at a time and
 * the order two of them come back in is the scheduler's business, not the run's.
 */
const canonical = (variables: Record<string, unknown>): string =>
  JSON.stringify(variables, (_key, held: unknown) =>
    held !== null && typeof held === 'object' && !Array.isArray(held)
      ? Object.fromEntries(
          Object.entries(held as Record<string, unknown>).sort(([one], [other]) => (one < other ? -1 : 1)),
        )
      : held,
  );

const requestKey = (request: TapedRequest): string =>
  'gql' in request ? `gql ${request.gql.query} ${canonical(request.gql.variables)}` : `rest ${request.rest}`;

const labelOf = (request: TapedRequest): string =>
  requestLabel('gql' in request ? { gql: request.gql.query } : { rest: request.rest });

const failureOf = (error: unknown): z.infer<typeof tapedFailure> =>
  error instanceof ApiRequestError
    ? {
        message: error.message,
        status: error.status,
        retryAfterMs: error.retryAfterMs,
        graphQLErrors: error.graphQLErrors,
      }
    : { message: error instanceof Error ? error.message : String(error) };

/**
 * Every request one run made and every answer it got, taken at the transport — which is the only
 * place all of them pass through, and the place the token is already behind.
 *
 * A request answered twice keeps the answer that came last, which is the one the run went on with:
 * the client sends a failed request again, so the attempt it gave up on decided nothing. One entry
 * for it, and so one request when it is replayed — a replay of a run that met a flaky instance is
 * cheaper than the run was, and the two censuses differ by exactly what the retries cost.
 */
export class TapeRecorder {
  readonly #taken = new Map<string, z.infer<typeof tapeEntry>>();

  #take<T>(request: TapedRequest, answer: Promise<T>): Promise<T> {
    return answer.then(
      (returned) => {
        this.#taken.set(requestKey(request), { request, returned });
        return returned;
      },
      (error: unknown) => {
        this.#taken.set(requestKey(request), { request, threw: failureOf(error) });
        throw error;
      },
    );
  }

  /** The same transport, with everything it carries written down on the way past. */
  recording(transport: GitLabTransport): GitLabTransport {
    return {
      gql: <T>(query: string, variables: Record<string, unknown>, signal: AbortSignal): Promise<T> =>
        this.#take({ gql: { query, variables } }, transport.gql<T>(query, variables, signal)),
      rest: <T>(url: string, signal: AbortSignal): Promise<T> =>
        this.#take({ rest: url }, transport.rest<T>(url, signal)),
    };
  }

  tape(run: TapedRun): Tape {
    return { recordedAt: new Date().toISOString(), run, entries: [...this.#taken.values()] };
  }
}

/**
 * A status, because the client decides whether to send a request again by reading one, and a tape
 * has no second answer to give. `501` is the one status that says a refusal is permanent, so it is
 * the one that gets a stale tape reported rather than retried five times first — and it is not a
 * refusal `unreachableStatus` reads, so a missing answer can never pass for an unreadable project.
 */
const NO_ANSWER = 501;

const noAnswer = (tape: Tape, request: TapedRequest): ApiRequestError =>
  new ApiRequestError(
    `This tape has no answer for ${labelOf(request)}. It was recorded ${tape.recordedAt} and frozen there, so ` +
      'a request it never saw is one the gather has learned to make since. Record a new tape with ' +
      '`pnpm tape:record`, and compare its runs only against each other.',
    { status: NO_ANSWER },
  );

/** The tape in place of the network: the same answers, in whatever order the gather asks for them. */
export const replaying = (tape: Tape): GitLabTransport => {
  const answers = new Map(tape.entries.map((entry) => [requestKey(entry.request), entry]));

  const answer = <T>(request: TapedRequest): Promise<T> => {
    const entry = answers.get(requestKey(request));
    if (entry === undefined) {
      return Promise.reject(noAnswer(tape, request));
    }
    return entry.threw === undefined
      ? Promise.resolve(entry.returned as T)
      : Promise.reject(new ApiRequestError(entry.threw.message, entry.threw));
  };

  return {
    gql: <T>(query: string, variables: Record<string, unknown>): Promise<T> => answer<T>({ gql: { query, variables } }),
    rest: <T>(url: string): Promise<T> => answer<T>({ rest: url }),
  };
};

/** This checkout. A tape under it is one a staging command can reach, so none is written there. */
export const CHECKOUT = resolve(fileURLToPath(import.meta.url), '../../../..');

/** Where tapes live instead: beside the account they are recordings of, and nowhere near a repository. */
export const TAPES_DIR = join(homedir(), '.gitlab-rebased', 'tapes');

const inside = (parent: string, child: string): boolean => {
  const within = relative(parent, child);
  return within !== '' && !within.startsWith('..') && !isAbsolute(within);
};

// A host and a username are somebody else's strings, and this one becomes a path. Anything that is
// not a name becomes a dash, so the name is one segment and reaches outside no directory.
const named = (part: string | number): string => String(part).replace(/[^A-Za-z0-9._-]/g, '-');

export const tapeFor = (run: TapedRun): string => {
  const host = URL.parse(run.instanceUrl)?.host ?? run.instanceUrl;

  return join(TAPES_DIR, `${named(host)}-${named(run.username)}-${named(run.year)}.json`);
};

/** What a recording holds, said before one is made rather than found out after. */
export const recordingWarning = (destination: string): string[] => [
  "A recording holds every answer the API gives: this account's private work, and the public work of",
  'everyone it touches. It must never enter the repository, where a merge request would publish it.',
  `Writing it to ${destination}, which is outside this checkout and out of reach of any staging command.`,
];

/**
 * Whether a tape can be recorded here, asked before the run rather than after it — a gather that
 * takes a quarter of an hour and then finds it has nowhere to put the result has wasted both.
 */
export const assertRecordable = async (destination: string): Promise<void> => {
  const at = resolve(destination);

  if (inside(CHECKOUT, at)) {
    throw new Error(
      `A tape holds private work, so none is written inside this checkout, where a staging command could ` +
        `reach it. ${at} is under ${CHECKOUT}; leave the destination unset to write it under ${TAPES_DIR}.`,
    );
  }

  // Whether anything is there, rather than whether a tape is: a directory or a half-written file
  // is as much in the way as a recording, and the answer to all three is the same one.
  const occupied = await stat(at).then(
    () => true,
    (error: unknown) => {
      if (!isMissing(error)) {
        throw error;
      }
      return false;
    },
  );

  if (occupied) {
    throw new Error(
      `Something is already at ${at}, and a tape is frozen once made: re-recording changes the data ` +
        'underneath, so a figure measured against the new tape cannot be compared with one measured against ' +
        'the old. Move or delete what is there to replace it.',
    );
  }
};

/** A file that is not there, as against one that could not be read: only the first has that fix. */
const isMissing = (error: unknown): boolean => error instanceof Error && 'code' in error && error.code === 'ENOENT';

/**
 * Written only where `assertRecordable` allows, and only where nothing is yet — `wx` rather than a
 * second look, so the freeze holds against the recording that started while this one was running.
 * Readable by its owner alone, for a machine other people also log in to.
 */
export const writeTape = async (destination: string, tape: Tape): Promise<void> => {
  const at = resolve(destination);

  await assertRecordable(at);
  await mkdir(dirname(at), { recursive: true, mode: 0o700 });
  await writeFile(at, JSON.stringify(tape), { flag: 'wx', mode: 0o600 });
};

const notATape = (from: string, cause: unknown): Error =>
  new Error(`${from} is not a tape: it needs the run it recorded, and an answer for every request.`, { cause });

export const readTape = async (from: string): Promise<Tape> => {
  const contents = await readFile(from, 'utf8').catch((error: unknown) => {
    if (!isMissing(error)) {
      throw error;
    }
    throw new Error(`There is no tape at ${from} — record one with \`pnpm tape:record\`.`, { cause: error });
  });

  let body: unknown;
  try {
    body = JSON.parse(contents);
  } catch (error) {
    // The shape a recording killed part way through its write leaves behind — which then holds the
    // destination against the re-recording that would fix it, so it has to say what is wrong.
    throw notATape(from, error);
  }

  const parsed = tapeShape.safeParse(body);
  if (!parsed.success) {
    throw notATape(from, parsed.error);
  }

  return parsed.data;
};

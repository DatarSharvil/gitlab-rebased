import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { RequestCensus } from './census';
import { GitLabApiClient } from './client';
import type { ETLConfig } from './config';
import { ETLProcessor } from './etl_processor';
import { GroupInfoClient } from './groups/group_info_client';
import { errorChain, Logger } from './logger';
import { ProjectInfoClient } from './projects/project_info_client';
import { ApiRequestError } from './request_failure';
import { overBound, withinBound } from './testing/connections';
import { withoutRetryBackoff } from './testing/etl_harness';

class SilentLogger extends Logger {
  override info(): void {}
  override success(): void {}
  override warning(): void {}
  override error(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}
}

class CapturingLogger extends Logger {
  readonly warnings: string[] = [];

  override info(): void {}
  override success(): void {}
  override error(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}

  override warning(message: string): void {
    this.warnings.push(message);
  }
}

const recordsSchema = z.object({ records: z.array(z.object({ id: z.string() })) });

/**
 * Fetches `total` records one request at a time, so a client that rejects on request N leaves the
 * processor part-way through — the shape every real processor is in when the API fails mid-run.
 */
class CountingProcessor extends ETLProcessor<string[], z.infer<typeof recordsSchema>> {
  constructor(
    dependencies: ConstructorParameters<typeof ETLProcessor>[0],
    private readonly total: number,
  ) {
    super(dependencies);
  }

  protected getProcessorName(): string {
    return 'counted_records';
  }

  protected getSchema(): z.ZodObject {
    return recordsSchema;
  }

  protected async extract(): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < this.total; i++) {
      ids.push(await this.client.fetchGql<string>('query {}', { i }));
    }
    return ids;
  }

  protected async transform(ids: string[]): Promise<z.infer<typeof recordsSchema>> {
    return { records: ids.map((id) => ({ id })) };
  }
}

const RESOLVE_BEFORE_FAILING = 3;

describe('a processor whose fetch fails part-way through', () => {
  let outputPath: string;

  const build = (options: { failAfter: number }) => {
    const logger = new SilentLogger();
    const config: ETLConfig = {
      token: 'test-token',
      instanceUrl: 'https://gitlab.example.com',
      username: 'test-user',
      year: 2026,
      outputPath,
    };

    let calls = 0;
    const client = new GitLabApiClient('test-token', config.instanceUrl, logger, {
      gql: <T>(): Promise<T> => {
        calls++;
        if (calls > options.failAfter) {
          // What GitLab's GraphQL controller answers for a statement timeout, which is retried to
          // exhaustion — so this is a transient failure that outlasted every attempt, not a refusal.
          return Promise.reject(
            new ApiRequestError('Request timed out. Please try a smaller set of records.', { status: 503 }),
          );
        }
        return Promise.resolve(`record-${calls}` as T);
      },
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    return new CountingProcessor(
      {
        client,
        logger,
        config,
        saveToDisk: true,
        projectInfoClient: new ProjectInfoClient(client, logger, config),
        groupInfoClient: new GroupInfoClient(client, logger, config),
      },
      RESOLVE_BEFORE_FAILING + 5,
    );
  };

  beforeEach(async () => {
    outputPath = await mkdtemp(path.join(tmpdir(), 'rebased-etl-'));
  });

  afterEach(async () => {
    await rm(outputPath, { recursive: true, force: true });
  });

  it('rejects rather than returning what it managed to collect', async () => {
    await withoutRetryBackoff(() =>
      expect(build({ failAfter: RESOLVE_BEFORE_FAILING }).process(undefined)).rejects.toThrow(),
    );
  });

  it('names the processor that failed, and chains to what the server said', async () => {
    const error = await withoutRetryBackoff(() =>
      build({ failAfter: RESOLVE_BEFORE_FAILING })
        .process(undefined)
        .catch((thrown: unknown) => thrown),
    );

    expect(errorChain(error).join('\n')).toMatch(/Failed to process counted_records/);
    expect(errorChain(error).join('\n')).toMatch(/Request timed out/);
  });

  it('writes no output file, so a later build cannot read a short dataset as a complete one', async () => {
    await withoutRetryBackoff(() =>
      build({ failAfter: RESOLVE_BEFORE_FAILING })
        .process(undefined)
        .catch(() => undefined),
    );

    expect(await readdir(outputPath)).toEqual([]);
  });

  it('still writes the file when every request succeeds', async () => {
    await build({ failAfter: Number.POSITIVE_INFINITY }).process(undefined);

    expect(await readdir(outputPath)).toEqual(['counted_records.json']);
  });
});

/**
 * The census attributes a request to the processor in flight when it went out, which only works if
 * something names the processor. The name is the processor's own, so this is where it is said.
 */
describe('the processor a request is charged to', () => {
  const REQUESTS = 4;

  it('is the one whose run issued it', async () => {
    const census = new RequestCensus();
    const logger = new SilentLogger();
    const config: ETLConfig = {
      token: 'test-token',
      instanceUrl: 'https://gitlab.example.com',
      username: 'test-user',
      year: 2026,
      outputPath: 'unused, because nothing is saved',
    };
    const client = new GitLabApiClient(
      'test-token',
      config.instanceUrl,
      logger,
      census.counting({
        gql: <T>(): Promise<T> => Promise.resolve('a record' as T),
        rest: () => Promise.reject(new Error('no REST call expected')),
      }),
    );

    await new CountingProcessor(
      {
        client,
        logger,
        config,
        saveToDisk: false,
        projectInfoClient: new ProjectInfoClient(client, logger, config),
        groupInfoClient: new GroupInfoClient(client, logger, config),
      },
      REQUESTS,
    ).process(undefined);

    expect(census.byProcessor()).toEqual([{ processor: 'counted_records', requests: REQUESTS }]);
  });
});

/**
 * The other half of the bound. Stating a bound in a query is only half a fix: the half that makes
 * it a fix rather than a silent truncation is the run saying when the bound turned out to be
 * wrong. Nothing else can say it — the records past the page were never in the answer, so no reader
 * downstream has anything to miss.
 */
describe('a processor whose bounded connection came back over its bound', () => {
  /** One request, whose answer the test supplies, and nothing done with what comes back. */
  class OneRequestProcessor extends ETLProcessor<unknown, Record<string, never>> {
    protected getProcessorName(): string {
      return 'one_request';
    }

    protected getSchema(): z.ZodObject {
      return z.object({});
    }

    protected extract(): Promise<unknown> {
      return this.client.fetchGql('query {}', {});
    }

    protected async transform(): Promise<Record<string, never>> {
      return {};
    }
  }

  const runOver = async (answer: unknown) => {
    const logger = new CapturingLogger();
    const config: ETLConfig = {
      token: 'test-token',
      instanceUrl: 'https://gitlab.example.com',
      username: 'test-user',
      year: 2026,
      outputPath: 'unused, because nothing is saved',
    };
    const client = new GitLabApiClient('test-token', config.instanceUrl, logger, {
      gql: <T>(): Promise<T> => Promise.resolve(answer as T),
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    await new OneRequestProcessor({
      client,
      logger,
      config,
      saveToDisk: false,
      projectInfoClient: new ProjectInfoClient(client, logger, config),
      groupInfoClient: new GroupInfoClient(client, logger, config),
    }).process(undefined);

    return logger.warnings;
  };

  it('warns, naming the field and how many records lost part of it', async () => {
    const warnings = await runOver({ labels: overBound([]) });

    expect(warnings.join('\n')).toContain('1 labels');
  });

  it('says nothing when every bound held', async () => {
    expect(await runOver({ labels: withinBound([]) })).toEqual([]);
  });
});

const injection = '<img src=x onerror=alert(1)>';

// The schema refuses an opener, so it passes only if the strip ran before validate(). Move the
// strip after validate() — into load(), where it would emit bytes no schema has seen — and this
// whole describe block goes red on validation rather than on the assertion.
const labelsSchema = z.object({ labels: z.array(z.object({ text: z.string().regex(/^[^<]*$/) })) });

class LabelProcessor extends ETLProcessor<string[], z.infer<typeof labelsSchema>> {
  constructor(
    dependencies: ConstructorParameters<typeof ETLProcessor>[0],
    private readonly texts: string[],
  ) {
    super(dependencies);
  }

  protected getProcessorName(): string {
    return 'labels';
  }

  protected getSchema(): z.ZodObject {
    return labelsSchema;
  }

  protected async extract(): Promise<string[]> {
    return this.texts;
  }

  protected async transform(texts: string[]): Promise<z.infer<typeof labelsSchema>> {
    return { labels: texts.map((text) => ({ text })) };
  }
}

describe('a processor handed a value a third party chose', () => {
  let outputPath: string;
  let logger: CapturingLogger;

  const build = (texts: string[]) => {
    logger = new CapturingLogger();
    const config: ETLConfig = {
      token: 'test-token',
      instanceUrl: 'https://gitlab.example.com',
      username: 'test-user',
      year: 2026,
      outputPath,
    };
    const client = new GitLabApiClient('test-token', config.instanceUrl, logger, {
      gql: () => Promise.reject(new Error('no GraphQL call expected')),
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    return new LabelProcessor(
      {
        client,
        logger,
        config,
        saveToDisk: true,
        projectInfoClient: new ProjectInfoClient(client, logger, config),
        groupInfoClient: new GroupInfoClient(client, logger, config),
      },
      texts,
    );
  };

  beforeEach(async () => {
    outputPath = await mkdtemp(path.join(tmpdir(), 'rebased-etl-'));
  });

  afterEach(async () => {
    await rm(outputPath, { recursive: true, force: true });
  });

  const writtenFile = () => readFile(path.join(outputPath, 'labels.json'), 'utf-8');

  it('writes no opener to disk', async () => {
    await build([injection]).process(undefined);

    expect(await writtenFile()).not.toContain('<');
  });

  it('returns the same value it wrote, so an in-memory consumer sees the stripped copy too', async () => {
    const returned = await build([injection]).process(undefined);

    expect(JSON.parse(await writtenFile())).toEqual(returned);
  });

  it('keeps the rest of the label, because a fork owner cannot edit a third party’s text', async () => {
    const returned = await build([`Vec<T> support`]).process(undefined);

    expect(returned.labels[0].text).toBe('VecT> support');
  });

  it('says which processor and which field, once', async () => {
    await build([injection, injection]).process(undefined);

    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]).toContain('labels');
    expect(logger.warnings[0]).toContain('labels[].text');
  });

  it('does not put the value it removed into the log', async () => {
    await build([injection]).process(undefined);

    expect(logger.warnings.join('\n')).not.toContain('onerror');
    expect(logger.warnings.join('\n')).not.toContain('img src=x');
  });

  it('stays silent on a dataset that carries none', async () => {
    await build(['An ordinary label']).process(undefined);

    expect(logger.warnings).toEqual([]);
  });

  // A Date has no own enumerable keys, so the walk rebuilds it as {}. The schema is what makes that
  // safe: it refuses the result, before load() writes anything, exactly as it refuses the Date.
  it('refuses a value the schema cannot describe, and writes nothing', async () => {
    const processor = build([new Date('2026-01-02T03:04:05Z') as unknown as string]);

    await expect(processor.process(undefined)).rejects.toThrow(/Failed to process labels/);
    expect(await readdir(outputPath)).toEqual([]);
  });
});

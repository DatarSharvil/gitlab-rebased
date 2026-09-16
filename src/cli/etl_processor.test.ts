import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { RequestCensus } from './census';
import { GitLabApiClient } from './client';
import type { ETLConfig } from './config';
import { ETLProcessor } from './etl_processor';
import { Gathered } from './gathered';
import { GroupInfoClient } from './groups/group_info_client';
import { errorChain, Logger } from './logger';
import { ProjectInfoClient } from './projects/project_info_client';
import { ApiRequestError } from './request_failure';
import { toDirectory, toMemory } from './sink';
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

// One request per record, so a client that rejects on request N leaves the processor part-way through.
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
      publicOnly: false,
    };

    let calls = 0;
    const client = new GitLabApiClient('test-token', config.instanceUrl, logger, {
      gql: <T>(): Promise<T> => {
        calls++;
        if (calls > options.failAfter) {
          // A statement timeout, retried to exhaustion: a transient failure that outlasted every attempt.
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
        sink: toDirectory(outputPath),
        gathered: new Gathered(),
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
    await withoutRetryBackoff(() => expect(build({ failAfter: RESOLVE_BEFORE_FAILING }).process()).rejects.toThrow());
  });

  it('names the processor that failed, and chains to what the server said', async () => {
    const error = await withoutRetryBackoff(() =>
      build({ failAfter: RESOLVE_BEFORE_FAILING })
        .process()
        .catch((thrown: unknown) => thrown),
    );

    expect(errorChain(error).join('\n')).toMatch(/Failed to process counted_records/);
    expect(errorChain(error).join('\n')).toMatch(/Request timed out/);
  });

  it('writes no output file, so a later build cannot read a short dataset as a complete one', async () => {
    await withoutRetryBackoff(() =>
      build({ failAfter: RESOLVE_BEFORE_FAILING })
        .process()
        .catch(() => undefined),
    );

    expect(await readdir(outputPath)).toEqual([]);
  });

  it('still writes the file when every request succeeds', async () => {
    await build({ failAfter: Number.POSITIVE_INFINITY }).process();

    expect(await readdir(outputPath)).toEqual(['counted_records.json']);
  });
});

// The census charges the processor in flight, which works only if something names it. This is where.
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
      publicOnly: false,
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
        published: false,
        sink: toMemory(),
        gathered: new Gathered(),
        projectInfoClient: new ProjectInfoClient(client, logger, config),
        groupInfoClient: new GroupInfoClient(client, logger, config),
      },
      REQUESTS,
    ).process();

    expect(census.byProcessor()).toEqual([{ processor: 'counted_records', requests: REQUESTS }]);
  });
});

// Nothing downstream can say a bound was wrong: the records past the page were never in the answer.
describe('a processor whose bounded connection came back over its bound', () => {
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
      publicOnly: false,
    };
    const client = new GitLabApiClient('test-token', config.instanceUrl, logger, {
      gql: <T>(): Promise<T> => Promise.resolve(answer as T),
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    await new OneRequestProcessor({
      client,
      logger,
      config,
      published: false,
      sink: toMemory(),
      gathered: new Gathered(),
      projectInfoClient: new ProjectInfoClient(client, logger, config),
      groupInfoClient: new GroupInfoClient(client, logger, config),
    }).process();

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

// The schema refuses an opener, so this block passes only if the strip ran before validate().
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
      publicOnly: false,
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
        sink: toDirectory(outputPath),
        gathered: new Gathered(),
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
    await build([injection]).process();

    expect(await writtenFile()).not.toContain('<');
  });

  it('returns the same value it wrote, so an in-memory consumer sees the stripped copy too', async () => {
    const returned = await build([injection]).process();

    expect(JSON.parse(await writtenFile())).toEqual(returned);
  });

  it('keeps the rest of the label, because a fork owner cannot edit a third party’s text', async () => {
    const returned = await build([`Vec<T> support`]).process();

    expect(returned.labels[0].text).toBe('VecT> support');
  });

  it('says which processor and which field, once', async () => {
    await build([injection, injection]).process();

    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]).toContain('labels');
    expect(logger.warnings[0]).toContain('labels[].text');
  });

  it('does not put the value it removed into the log', async () => {
    await build([injection]).process();

    expect(logger.warnings.join('\n')).not.toContain('onerror');
    expect(logger.warnings.join('\n')).not.toContain('img src=x');
  });

  it('stays silent on a dataset that carries none', async () => {
    await build(['An ordinary label']).process();

    expect(logger.warnings).toEqual([]);
  });

  // A Date has no own enumerable keys, so the walk rebuilds it as {}, which the schema refuses before load().
  it('refuses a value the schema cannot describe, and writes nothing', async () => {
    const processor = build([new Date('2026-01-02T03:04:05Z') as unknown as string]);

    await expect(processor.process()).rejects.toThrow(/Failed to process labels/);
    expect(await readdir(outputPath)).toEqual([]);
  });
});

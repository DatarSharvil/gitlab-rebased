import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import { GitLabApiClient } from './client';
import type { ETLConfig } from './config';
import { ETLProcessor } from './etl_processor';
import { GroupInfoClient } from './groups/group_info_client';
import { errorChain, Logger } from './logger';
import { ProjectInfoClient } from './projects/project_info_client';

class SilentLogger extends Logger {
  override info(): void {}
  override success(): void {}
  override warning(): void {}
  override error(): void {}
  override debug(): void {}
  override safe(): void {}
  override pastel(): void {}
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
      projectPath: 'test-group/test-project',
    };

    let calls = 0;
    const client = new GitLabApiClient('test-token', config.instanceUrl, logger, {
      gql: <T>(): Promise<T> => {
        calls++;
        if (calls > options.failAfter) {
          return Promise.reject(new Error('Request timed out. Please try a smaller set of records.'));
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
    await expect(build({ failAfter: RESOLVE_BEFORE_FAILING }).process(undefined)).rejects.toThrow();
  });

  it('names the processor that failed, and chains to what the server said', async () => {
    const error = await build({ failAfter: RESOLVE_BEFORE_FAILING })
      .process(undefined)
      .catch((thrown: unknown) => thrown);

    expect(errorChain(error).join('\n')).toMatch(/Failed to process counted_records/);
    expect(errorChain(error).join('\n')).toMatch(/Request timed out/);
  });

  it('writes no output file, so a later build cannot read a short dataset as a complete one', async () => {
    await build({ failAfter: RESOLVE_BEFORE_FAILING })
      .process(undefined)
      .catch(() => undefined);

    expect(await readdir(outputPath)).toEqual([]);
  });

  it('still writes the file when every request succeeds', async () => {
    await build({ failAfter: Number.POSITIVE_INFINITY }).process(undefined);

    expect(await readdir(outputPath)).toEqual(['counted_records.json']);
  });
});

import { describe, expect, it } from 'vitest';
import { asyncLocalScope } from '../async_scope';
import { RequestCensus } from '../census';
import { GitLabApiClient } from '../client';
import type { ETLConfig } from '../config';
import { EVERYTHING_PUBLIC } from '../testing/classifier';
import { overBound, withinBound } from '../testing/connections';
import { ASKS_NOTHING, withoutRetryBackoff } from '../testing/etl_harness';
import { type SilentLogger, silentLogger } from '../testing/silent_logger';
import { ETLProcessor } from './etl_processor';
import { Gathered, type GatheredRecords } from './gathered';
import { errorChain } from './logger';
import { ApiRequestError } from './request_failure';

const scope = asyncLocalScope();

type Groups = GatheredRecords['groups'];

const groupsOf = (paths: string[]): Groups => ({
  groups: paths.map((fullPath) => ({ id: fullPath, fullPath, visibility: 'public' })),
});

class CountingProcessor extends ETLProcessor<string[], Groups> {
  constructor(
    dependencies: ConstructorParameters<typeof ETLProcessor>[0],
    private readonly total: number,
  ) {
    super(dependencies);
  }

  readonly takes = [] as const;

  readonly gathers = 'groups' as const;

  protected async extract(): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < this.total; i++) {
      ids.push(await this.client.fetchGql<string>('query {}', { i }));
    }
    return ids;
  }

  protected async transform(ids: string[]): Promise<Groups> {
    return groupsOf(ids);
  }
}

const RESOLVE_BEFORE_FAILING = 3;

describe('a processor whose fetch fails part-way through', () => {
  const build = (options: { failAfter: number }) => {
    const logger = silentLogger();
    const config: ETLConfig = {
      instanceUrl: 'https://gitlab.example.com',
      username: 'test-user',
      year: 2026,
      publicOnly: false,
    };

    let calls = 0;
    const client = new GitLabApiClient(logger, {
      gql: <T>(): Promise<T> => {
        calls++;
        if (calls > options.failAfter) {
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
        gathered: new Gathered(),
        classifier: EVERYTHING_PUBLIC,
        scope,
      },
      RESOLVE_BEFORE_FAILING + 5,
    );
  };

  it('names the processor that failed, and chains to what the server said', async () => {
    const error = await withoutRetryBackoff(() =>
      build({ failAfter: RESOLVE_BEFORE_FAILING })
        .process()
        .catch((thrown: unknown) => thrown),
    );

    expect(errorChain(error).join('\n')).toMatch(/Failed to process groups/);
    expect(errorChain(error).join('\n')).toMatch(/Request timed out/);
  });
});

describe('the processor a request is charged to', () => {
  const REQUESTS = 4;

  it('is the one whose run issued it', async () => {
    const census = new RequestCensus(scope);
    const logger = silentLogger();
    const config: ETLConfig = {
      instanceUrl: 'https://gitlab.example.com',
      username: 'test-user',
      year: 2026,
      publicOnly: false,
    };
    const client = new GitLabApiClient(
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
        gathered: new Gathered(),
        classifier: EVERYTHING_PUBLIC,
        scope,
      },
      REQUESTS,
    ).process();

    expect(census.byProcessor()).toEqual([expect.objectContaining({ processor: 'groups', requests: REQUESTS })]);
  });
});

describe('a processor whose bounded connection came back over its bound', () => {
  class OneRequestProcessor extends ETLProcessor<unknown, Groups> {
    readonly takes = [] as const;

    readonly gathers = 'groups' as const;

    protected extract(): Promise<unknown> {
      return this.client.fetchGql('query {}', {});
    }

    protected async transform(): Promise<Groups> {
      return groupsOf([]);
    }
  }

  const runOver = async (answer: unknown) => {
    const logger = silentLogger();
    const config: ETLConfig = {
      instanceUrl: 'https://gitlab.example.com',
      username: 'test-user',
      year: 2026,
      publicOnly: false,
    };
    const client = new GitLabApiClient(logger, {
      gql: <T>(): Promise<T> => Promise.resolve(answer as T),
      rest: () => Promise.reject(new Error('no REST call expected')),
    });

    await new OneRequestProcessor({
      client,
      logger,
      config,
      gathered: new Gathered(),
      classifier: EVERYTHING_PUBLIC,
      scope,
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

class GroupPathProcessor extends ETLProcessor<string[], Groups> {
  constructor(
    dependencies: ConstructorParameters<typeof ETLProcessor>[0],
    private readonly texts: string[],
  ) {
    super(dependencies);
  }

  readonly takes = [] as const;

  readonly gathers = 'groups' as const;

  protected async extract(): Promise<string[]> {
    return this.texts;
  }

  protected async transform(texts: string[]): Promise<Groups> {
    return groupsOf(texts);
  }
}

describe('a processor handed a value a third party chose', () => {
  let logger: SilentLogger;
  let gathered: Gathered;

  const build = (texts: string[]) => {
    logger = silentLogger();
    const config: ETLConfig = {
      instanceUrl: 'https://gitlab.example.com',
      username: 'test-user',
      year: 2026,
      publicOnly: false,
    };
    const client = new GitLabApiClient(logger, ASKS_NOTHING);

    gathered = new Gathered();

    return new GroupPathProcessor(
      {
        client,
        logger,
        config,
        gathered,
        classifier: EVERYTHING_PUBLIC,
        scope,
      },
      texts,
    );
  };

  it('gathers and returns the copy with no opener', async () => {
    const returned = await build([injection]).process();

    expect(JSON.stringify(gathered.take('groups'))).not.toContain('<');
    expect(returned).toEqual(gathered.take('groups'));
  });

  it('says which processor and which field, once', async () => {
    await build([injection, injection]).process();

    expect(logger.warnings).toHaveLength(1);
    expect(logger.warnings[0]).toContain('groups');
    expect(logger.warnings[0]).toContain('groups[].fullPath');
  });

  it('does not put the value it removed into the log', async () => {
    await build([injection]).process();

    expect(logger.warnings.join('\n')).not.toContain('onerror');
    expect(logger.warnings.join('\n')).not.toContain('img src=x');
  });

  it('stays silent on a dataset that carries none', async () => {
    await build(['an-ordinary-group']).process();

    expect(logger.warnings).toEqual([]);
  });

  // A Date has no own enumerable keys, so the walk rebuilds it as {}.
  it('refuses a value the schema cannot describe, and gathers nothing', async () => {
    const processor = build([new Date('2026-01-02T03:04:05Z') as unknown as string]);

    await expect(processor.process()).rejects.toThrow(/Failed to process groups/);
    expect(() => gathered.take('groups')).toThrow(/has not gathered groups/);
  });
});

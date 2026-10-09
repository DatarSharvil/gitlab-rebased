import { CONNECTION_PAGE, errorMessage, type GitLabApiClient, timedOut } from '../client';
import type { Logger } from './logger';
import { requestLabel } from './request_failure';

export const ISSUE_BATCH = CONNECTION_PAGE;

/** Cut to query complexity, not page size: this batch scores 118 of gitlab.com's 250. Measured 2026-09-14. */
export const MERGE_REQUEST_BATCH = 25;

export const inBatches = <TRecord>(records: readonly TRecord[], size: number): TRecord[][] => {
  const batches: TRecord[][] = [];
  for (let index = 0; index < records.length; index += size) {
    batches.push(records.slice(index, index + size));
  }
  return batches;
};

export const batchedByProject = <TRecord>(
  records: Iterable<TRecord>,
  projectFullPathOf: (record: TRecord) => string,
  size: number,
): { projectFullPath: string; batch: TRecord[] }[] => {
  const byProject = new Map<string, TRecord[]>();
  for (const record of records) {
    const projectFullPath = projectFullPathOf(record);
    const held = byProject.get(projectFullPath);
    if (held) {
      held.push(record);
    } else {
      byProject.set(projectFullPath, [record]);
    }
  }

  return [...byProject].flatMap(([projectFullPath, projectRecords]) =>
    inBatches(projectRecords, size).map((batch) => ({ projectFullPath, batch })),
  );
};

export interface Asking {
  readonly client: GitLabApiClient;
  readonly logger: Logger;
}

export interface Asked {
  readonly query: string;
  readonly variables: Record<string, unknown>;
}

export interface BatchQuery<TRecord, TData, TNode> {
  readonly atOnce: number;
  readonly ask: (part: TRecord[]) => Asked;
  readonly read: (data: TData) => readonly TNode[];
}

export interface Matching<TRecord, TNode> {
  readonly record: (record: TRecord) => string;
  readonly node: (node: TNode) => string;
}

export const BY_IID: Matching<{ readonly iid: string }, { readonly iid: string }> = {
  record: ({ iid }) => iid,
  node: ({ iid }) => iid,
};

export interface ProjectQuery<TRecord extends { readonly iid: string }, TData, TNode> {
  readonly atOnce: number;
  readonly projectOf: (record: TRecord) => string;
  readonly ask: (projectFullPath: string, iids: string[]) => Asked;
  /** Null where GitLab answered with no project, which is how GraphQL refuses one. */
  readonly read: (data: TData) => readonly TNode[] | null | undefined;
  readonly matchedBy: Matching<TRecord, TNode>;
  readonly pageAfterATimeout?: (projectFullPath: string, iid: string) => Promise<TNode>;
}

const inHalves = async <TRecord, TAnswer>(
  logger: Logger,
  batch: TRecord[],
  ask: (part: TRecord[]) => Promise<TAnswer>,
  whenOneTimesOut?: (record: TRecord) => Promise<TAnswer>,
): Promise<TAnswer[]> => {
  try {
    return [await ask(batch)];
  } catch (error) {
    const [record] = batch;
    if (!timedOut(error) || record === undefined) {
      throw error;
    }

    if (batch.length > 1) {
      const middle = Math.ceil(batch.length / 2);
      logger.warning(`${errorMessage(error)} for ${batch.length} records; asking for ${middle} at a time`);
      const halves = await Promise.all([
        inHalves(logger, batch.slice(0, middle), ask, whenOneTimesOut),
        inHalves(logger, batch.slice(middle), ask, whenOneTimesOut),
      ]);
      return halves.flat();
    }

    if (whenOneTimesOut === undefined) {
      throw error;
    }
    logger.warning(`${errorMessage(error)} for one record; paging what it holds`);
    return [await whenOneTimesOut(record)];
  }
};

export const askedInBatches = async <TRecord, TData, TNode>(
  { client, logger }: Asking,
  query: BatchQuery<TRecord, TData, TNode>,
  records: readonly TRecord[],
): Promise<TNode[]> => {
  const batches = await Promise.all(
    inBatches(records, query.atOnce).map((batch) =>
      inHalves(logger, batch, async (part) => {
        const { query: document, variables } = query.ask(part);
        return query.read(await client.fetchGql<TData>(document, variables));
      }),
    ),
  );

  return batches.flatMap((parts) => parts.flat());
};

export const askedByProject = async <TRecord extends { readonly iid: string }, TData, TNode>(
  { client, logger }: Asking,
  query: ProjectQuery<TRecord, TData, TNode>,
  records: Iterable<TRecord>,
): Promise<Map<TRecord, TNode | undefined>> => {
  const answered = new Map<TRecord, TNode | undefined>();
  const { pageAfterATimeout, matchedBy } = query;

  await Promise.all(
    batchedByProject(records, query.projectOf, query.atOnce).map(async ({ projectFullPath, batch }) => {
      const asked = (part: TRecord[]): Asked =>
        query.ask(
          projectFullPath,
          part.map(({ iid }) => iid),
        );

      const parts = await inHalves(
        logger,
        batch,
        async (part) => {
          const { query: document, variables } = asked(part);
          return query.read(await client.fetchGql<TData>(document, variables));
        },
        pageAfterATimeout && (async ({ iid }) => [await pageAfterATimeout(projectFullPath, iid)]),
      );

      const refusals = parts.filter((nodes) => nodes === null || nodes === undefined).length;
      if (refusals > 0) {
        for (let refusal = 0; refusal < refusals; refusal++) {
          client.unreachable.record('absent');
        }
        const label = requestLabel({ gql: asked(batch).query });
        logger.info(
          `Skipping ${batch.length} record${batch.length === 1 ? '' : 's'} asked for in ${label}: project ${logger.ref(projectFullPath)} answered with no project`,
        );
        return;
      }

      const byKey = new Map(parts.flatMap((nodes) => nodes ?? []).map((node) => [matchedBy.node(node), node]));
      for (const record of batch) {
        answered.set(record, byKey.get(matchedBy.record(record)));
      }
    }),
  );

  return answered;
};

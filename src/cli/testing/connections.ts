import { CONNECTION_PAGE, type Connection } from '../client';
import type { Bounded } from '../run/truncation';

export const onePage = <TNode>(nodes: TNode[]): Connection<TNode> => ({
  nodes,
  pageInfo: { hasNextPage: false, endCursor: null },
});

export const pagesOf = <TNode>(pages: TNode[][]): Connection<TNode>[] =>
  pages.map((nodes, index) => ({
    nodes,
    pageInfo: { hasNextPage: index < pages.length - 1, endCursor: `cursor-${index}` },
  }));

export const withinBound = <TNode>(nodes: TNode[]): Bounded<TNode> => ({
  nodes,
  pageInfo: { hasNextPage: false },
});

export const overBound = <TNode>(nodes: TNode[]): Bounded<TNode> => ({
  nodes,
  pageInfo: { hasNextPage: true },
});

export const boundedTo = <TNode>(size: number, nodes: TNode[]): Bounded<TNode> =>
  nodes.length > size ? overBound(nodes.slice(0, size)) : withinBound(nodes);

/** Also what GitLab gives a connection that asks for no page size. */
export const PAGE_SIZE = CONNECTION_PAGE;

export const pageFrom = <TNode>(nodes: readonly TNode[], after: unknown, first?: unknown): Connection<TNode> => {
  const from = typeof after === 'string' ? Number(after.slice('cursor-'.length)) : 0;
  const to = from + (typeof first === 'number' ? first : PAGE_SIZE);

  return {
    nodes: nodes.slice(from, to),
    pageInfo: { hasNextPage: to < nodes.length, endCursor: to < nodes.length ? `cursor-${to}` : null },
  };
};

import type { Connection } from '../client';

/**
 * The whole connection in one request: every node, and nothing the walk would ask for after it.
 * Typed as the client's own shape, so a change to what the walk requires fails here rather than
 * in the middle of a processor's suite.
 */
export const onePage = <TNode>(nodes: TNode[]): Connection<TNode> => ({
  nodes,
  pageInfo: { hasNextPage: false, endCursor: null },
});

/** As many requests as there are entries, each promising the next and the last promising none. */
export const pagesOf = <TNode>(pages: TNode[][]): Connection<TNode>[] =>
  pages.map((nodes, index) => ({
    nodes,
    pageInfo: { hasNextPage: index < pages.length - 1, endCursor: `cursor-${index}` },
  }));

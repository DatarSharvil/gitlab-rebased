import { CONNECTION_PAGE, type Connection } from '../client';
import type { Bounded } from '../truncation';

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

/**
 * A connection the run bounds rather than walks, answered inside its bound — which is what the
 * double answers with wherever the world it holds cannot hold more than a page of them.
 */
export const withinBound = <TNode>(nodes: TNode[]): Bounded<TNode> => ({
  nodes,
  pageInfo: { hasNextPage: false },
});

/** And what a bound that turned out to be wrong comes back as: a page, and word of more. */
export const overBound = <TNode>(nodes: TNode[]): Bounded<TNode> => ({
  nodes,
  pageInfo: { hasNextPage: true },
});

/**
 * Whichever of the two the nodes call for, cut where the query said to. For a connection whose
 * length is a fact about the record rather than a number the caller chose: an issue holds as many
 * links as somebody gave it, and a double that always fits is one no bound can be tested against.
 */
export const boundedTo = <TNode>(size: number, nodes: TNode[]): Bounded<TNode> =>
  nodes.length > size ? overBound(nodes.slice(0, size)) : withinBound(nodes);

/** What every connection the CLI walks asks for, and what GitLab gives the one that asks nothing. */
export const PAGE_SIZE = CONNECTION_PAGE;

/**
 * One page of a collection, cut where the cursor the walk was last given says to. The same
 * collection answered whatever order the pages are asked for, which is what a connection does and
 * what a list of prepared pages cannot: the walk decides how many requests it makes, so a
 * collection under one page is one request here and over it is two, with nothing to keep in step.
 */
export const pageFrom = <TNode>(nodes: readonly TNode[], after: unknown): Connection<TNode> => {
  const from = typeof after === 'string' ? Number(after.slice('cursor-'.length)) : 0;
  const to = from + PAGE_SIZE;

  return {
    nodes: nodes.slice(from, to),
    pageInfo: { hasNextPage: to < nodes.length, endCursor: to < nodes.length ? `cursor-${to}` : null },
  };
};

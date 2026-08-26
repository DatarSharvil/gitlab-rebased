import type { GraphData } from "../graph";

export const NODE_COUNT_LIMIT = 2500;

export const validateNodeCount = (graphData: GraphData): boolean => {
    const nodeCount = Object.keys(graphData.nodes).length;
    return nodeCount <= NODE_COUNT_LIMIT;
};

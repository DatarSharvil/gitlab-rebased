import type { Node } from "v-network-graph";
import type { Epic, Issue, MergeRequest } from "../../../shared/GitLabNetworkSchema";

export type NodeType = {
    data: {
        name: string;
        url: string;
        type: "epic" | "issue" | "mr";
        displayName: "Epic" | "Issue" | "Merge Request";
        iconSize: number;
        isDirectlyRelatedToUser: boolean;
    };
} & Node;

export type GraphData = {
    nodes: Record<string, NodeType>;
    edges: Record<string, { source: string; target: string }>;
};

export const calculateEpicDescendants = (
    epicId: string,
    epics: Epic[],
): { directChildren: number; totalDescendants: number } => {
    const directChildren = epics.filter((e) => e.parentId === epicId).length;
    let totalDescendants = directChildren;

    for (const childEpic of epics.filter((e) => e.parentId === epicId)) {
        totalDescendants += calculateEpicDescendants(childEpic.id, epics).totalDescendants;
    }

    return { directChildren, totalDescendants };
};

export const getEpicNodeSize = (epicId: string, epics: Epic[]): number => {
    const { directChildren, totalDescendants } = calculateEpicDescendants(epicId, epics);
    // Base size is 28, increase by 4 for each direct child and 2 for each descendant
    // We've capped the maximum size increase to maintain readability
    const maxSizeIncrease = 20;
    const sizeIncrease = Math.min(directChildren * 4 + totalDescendants * 2, maxSizeIncrease);
    const nodeSize = 28 + sizeIncrease;
    return nodeSize;
};

function truncateText(text: string, maxLength: number): string {
    return text.length > maxLength ? `${text.substring(0, maxLength)}...` : text;
}

/**
 * Compute the graph data from raw data
 * exported by the CLI Tool.
 * See the CLI Tool README for more information.
 */
export const computeGraphData = ({
    epics,
    issues,
    mergeRequests,
}: {
    epics: Epic[];
    issues: Issue[];
    mergeRequests: MergeRequest[];
}): GraphData => {
    const nodes: Record<string, NodeType> = {};
    const edges: Record<string, { source: string; target: string }> = {};
    let edgeId = 1;

    for (const epic of epics) {
        const nodeData = {
            type: "epic",
            displayName: "Epic",
            iconSize: getEpicNodeSize(epic.id, epics),
            isDirectlyRelatedToUser: epic.isDirectlyRelatedToUser,
            name: epic.isPrivate ? "Private Epic" : truncateText(epic.title, 20),
            url: epic.isPrivate ? "" : epic.webUrl,
        } satisfies NodeType["data"];
        nodes[`epic-${epic.id}`] = {
            data: nodeData,
        };

        if (epic.parentId) {
            edges[`edge-${edgeId++}`] = {
                source: `epic-${epic.parentId}`,
                target: `epic-${epic.id}`,
            };
        }
    }

    for (const issue of issues) {
        const nodeData = {
            type: "issue",
            displayName: "Issue",
            iconSize: 22,
            isDirectlyRelatedToUser: issue.isDirectlyRelatedToUser,
            name: issue.isPrivate ? "Private Issue" : truncateText(issue.title, 20),
            url: issue.isPrivate ? "" : issue.webUrl,
        } satisfies NodeType["data"];
        nodes[`issue-${issue.id}`] = {
            data: nodeData,
        };
        edges[`edge-${edgeId++}`] = {
            source: `epic-${issue.epicId}`,
            target: `issue-${issue.id}`,
        };
        if (issue.linkedIssueIds) {
            for (const linkedIssueId of issue.linkedIssueIds) {
                if (linkedIssueId > issue.id) {
                    edges[`edge-${edgeId++}`] = {
                        source: `issue-${issue.id}`,
                        target: `issue-${linkedIssueId}`,
                    };
                }
            }
        }
    }

    for (const mr of mergeRequests) {
        const nodeData = {
            type: "mr",
            displayName: "Merge Request",
            iconSize: 18,
            isDirectlyRelatedToUser: mr.isDirectlyRelatedToUser,
            name: mr.isPrivate ? "Private Merge Request" : truncateText(mr.title, 20),
            url: mr.isPrivate ? "" : mr.webUrl,
        } satisfies NodeType["data"];
        nodes[`mr-${mr.id}`] = {
            data: nodeData,
        };
        for (const issueId of mr.issueIds) {
            edges[`edge-${edgeId++}`] = {
                source: `issue-${issueId}`,
                target: `mr-${mr.id}`,
            };
        }
    }

    const positions: Record<string, { x: number; y: number }> = {};
    const totalNodes = Object.keys(nodes).length;
    const radius = Math.min(300, Math.max(150, totalNodes * 25));
    const angleStep = (2 * Math.PI) / totalNodes;

    Object.keys(nodes).forEach((nodeId, index) => {
        positions[nodeId] = {
            x: radius * Math.cos(index * angleStep),
            y: radius * Math.sin(index * angleStep),
        };
    });

    return {
        nodes,
        edges,
    };
};

export const getNodeData = (graphData: GraphData, nodeId: string) => {
    return graphData.nodes[nodeId]?.data;
};

export const getAllDescendants = (graphData: GraphData, nodeId: string) => {
    const descendants: string[] = [];
    const allEdges = Object.values(graphData.edges);

    const traverse = (currentId: string) => {
        const childEdges = allEdges.filter((edge) => edge.source === currentId);
        for (const edge of childEdges) {
            const targetId = edge.target;
            if (!descendants.includes(targetId)) {
                descendants.push(targetId);
                traverse(targetId);
            }
        }
    };

    traverse(nodeId);
    return descendants;
};

export const openAllDescendants = (graphData: GraphData, nodeId: string) => {
    const descendants = getAllDescendants(graphData, nodeId);
    for (const id of descendants) {
        const data = getNodeData(graphData, id);
        if (data?.url) {
            window.open(data.url, "_blank");
        }
    }
};

export const getNodeDepth = (graphData: GraphData, rootId: string, nodeId: string): number => {
    const allEdges = Object.values(graphData.edges);
    let depth = 1;
    let currentId = nodeId;

    while (currentId !== rootId) {
        const parentEdge = allEdges.find((edge) => edge.target === currentId);
        if (!parentEdge) break;
        currentId = parentEdge.source;
        depth++;
    }

    return depth;
};

export const getDirectChildren = (graphData: GraphData, nodeId: string): string[] => {
    const allEdges = Object.values(graphData.edges);
    return allEdges.filter((edge) => edge.source === nodeId).map((edge) => edge.target);
};

export const getHighestParentEpic = (graphData: GraphData, nodeId: string): string => {
    const allEdges = Object.values(graphData.edges);
    let currentId = nodeId;
    let highestParentId = nodeId;

    while (true) {
        const parentEdge = allEdges.find((edge) => edge.target === currentId);
        if (!parentEdge) break;

        const parentNode = graphData.nodes[parentEdge.source];
        if (!parentNode || parentNode.data.type !== "epic") break;

        highestParentId = parentEdge.source;
        currentId = parentEdge.source;
    }

    return highestParentId;
};

export const getParentEpic = (graphData: GraphData, nodeId: string): string | null => {
    const allEdges = Object.values(graphData.edges);
    let currentId = nodeId;

    while (true) {
        const parentEdge = allEdges.find((edge) => edge.target === currentId);
        if (!parentEdge) return null;

        const parentNode = graphData.nodes[parentEdge.source];
        if (!parentNode) return null;

        if (parentNode.data.type === "epic") {
            return parentEdge.source;
        }
        currentId = parentEdge.source;
    }
};

export const getAllDescendantsWithEdges = (
    graphData: GraphData,
    nodeId: string,
): { nodes: string[]; edges: string[] } => {
    const descendants: string[] = [];
    const descendantEdges: string[] = [];
    const allEdges = Object.entries(graphData.edges);

    const traverse = (currentId: string) => {
        const childEdges = allEdges.filter(([_, edge]) => edge.source === currentId);
        for (const [edgeId, edge] of childEdges) {
            const targetId = edge.target;
            if (!descendants.includes(targetId)) {
                descendants.push(targetId);
                descendantEdges.push(edgeId);
                traverse(targetId);
            }
        }
    };

    traverse(nodeId);
    return { nodes: descendants, edges: descendantEdges };
};

export const getParentIssues = (graphData: GraphData, mrNodeId: string): string[] => {
    const allEdges = Object.values(graphData.edges);
    return allEdges
        .filter((edge) => edge.target === mrNodeId && graphData.nodes[edge.source]?.data.type === "issue")
        .map((edge) => edge.source);
};

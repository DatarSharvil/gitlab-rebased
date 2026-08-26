import type { Epic, Issue, MergeRequest } from "../../../../shared/GitLabNetworkSchema";
import * as Graph from "../graph";

interface FilterState {
    selectedMrTypes: string[];
    showUserCreatedEpics: boolean;
    showUserCreatedIssues: boolean;
    selectedEpics: string[];
    selectedIssues: string[];
    selectedMrs: string[];
    selectedProjects: string[];
}

export const getRelatedNodesForSpecificFilters = (
    graphData: Graph.GraphData,
    selectedEpics: string[],
    selectedIssues: string[],
    selectedMrs: string[],
): Set<string> => {
    const relatedNodes = new Set<string>();

    for (const epicId of selectedEpics) {
        const epicNodeId = `epic-${epicId}`;
        relatedNodes.add(epicNodeId);

        const { nodes: descendants } = Graph.getAllDescendantsWithEdges(graphData, epicNodeId);
        for (const nodeId of descendants) {
            relatedNodes.add(nodeId);
        }
    }

    for (const issueId of selectedIssues) {
        const issueNodeId = `issue-${issueId}`;
        relatedNodes.add(issueNodeId);

        let currentId = issueNodeId;
        while (true) {
            const parentEpic = Graph.getParentEpic(graphData, currentId);
            if (!parentEpic) break;
            relatedNodes.add(parentEpic);
            currentId = parentEpic;
        }

        const { nodes: descendants } = Graph.getAllDescendantsWithEdges(graphData, issueNodeId);
        for (const nodeId of descendants) {
            relatedNodes.add(nodeId);
        }
    }

    for (const mrId of selectedMrs) {
        const mrNodeId = `mr-${mrId}`;
        relatedNodes.add(mrNodeId);

        const parentIssues = Graph.getParentIssues(graphData, mrNodeId);
        for (const issueId of parentIssues) {
            relatedNodes.add(issueId);

            let currentId = issueId;
            while (true) {
                const parentEpic = Graph.getParentEpic(graphData, currentId);
                if (!parentEpic) break;
                relatedNodes.add(parentEpic);
                currentId = parentEpic;
            }
        }
    }

    return relatedNodes;
};

export const getFilteredData = (
    epics: Epic[],
    issues: Issue[],
    mergeRequests: MergeRequest[],
    initialGraphData: Graph.GraphData,
    filters: FilterState,
) => {
    let filteredMrs = mergeRequests;
    let filteredIssues = issues;
    let filteredEpics = epics;

    // Ensure we have arrays even if they're proxies
    const selectedMrTypes = Array.from(filters.selectedMrTypes || []);
    const selectedEpics = Array.from(filters.selectedEpics || []);
    const selectedIssues = Array.from(filters.selectedIssues || []);
    const selectedMrs = Array.from(filters.selectedMrs || []);
    const selectedProjects = Array.from(filters.selectedProjects || []);

    if (
        !selectedMrTypes.length &&
        !filters.showUserCreatedEpics &&
        !filters.showUserCreatedIssues &&
        !selectedEpics.length &&
        !selectedIssues.length &&
        !selectedMrs.length &&
        !selectedProjects.length
    ) {
        return { epics, issues, mergeRequests };
    }

    if (selectedProjects.length > 0) {
        filteredIssues = filteredIssues.filter(
            (issue) => !issue.isPrivate && selectedProjects.includes(issue.projectGid),
        );
        filteredMrs = filteredMrs.filter((mr) => !mr.isPrivate && selectedProjects.includes(mr.projectGid));
    }

    if (selectedEpics.length || selectedIssues.length || selectedMrs.length) {
        const relatedNodes = getRelatedNodesForSpecificFilters(
            initialGraphData,
            selectedEpics,
            selectedIssues,
            selectedMrs,
        );

        filteredEpics = filteredEpics.filter((epic) => relatedNodes.has(`epic-${epic.id}`));
        filteredIssues = filteredIssues.filter((issue) => relatedNodes.has(`issue-${issue.id}`));
        filteredMrs = filteredMrs.filter((mr) => relatedNodes.has(`mr-${mr.id}`));

        return { epics: filteredEpics, issues: filteredIssues, mergeRequests: filteredMrs };
    }

    if (selectedMrTypes.length > 0) {
        filteredMrs = filteredMrs.filter((mr) => mr.mrType.some((type) => selectedMrTypes.includes(type)));

        const mrRelatedNodes = new Set<string>();
        for (const mr of filteredMrs) {
            const mrNodeId = `mr-${mr.id}`;
            mrRelatedNodes.add(mrNodeId);

            const parentIssues = Graph.getParentIssues(initialGraphData, mrNodeId);
            for (const issueId of parentIssues) {
                mrRelatedNodes.add(issueId);

                let currentId = issueId;
                while (true) {
                    const parentEpic = Graph.getParentEpic(initialGraphData, currentId);
                    if (!parentEpic) break;
                    mrRelatedNodes.add(parentEpic);
                    currentId = parentEpic;
                }
            }
        }

        filteredIssues = filteredIssues.filter((issue) => mrRelatedNodes.has(`issue-${issue.id}`));
        filteredEpics = filteredEpics.filter((epic) => mrRelatedNodes.has(`epic-${epic.id}`));
    }

    const userContentNodes = new Set<string>();

    if (filters.showUserCreatedEpics) {
        for (const epic of filteredEpics) {
            if (epic.epicType.includes("Authored")) {
                const epicNodeId = `epic-${epic.id}`;
                userContentNodes.add(epicNodeId);

                const { nodes: descendants } = Graph.getAllDescendantsWithEdges(initialGraphData, epicNodeId);
                for (const id of descendants) {
                    userContentNodes.add(id);
                }
            }
        }
    }

    if (filters.showUserCreatedIssues) {
        for (const issue of filteredIssues) {
            if (issue.issueType.includes("Authored")) {
                const issueNodeId = `issue-${issue.id}`;
                userContentNodes.add(issueNodeId);

                let currentId = issueNodeId;
                while (true) {
                    const parentEpic = Graph.getParentEpic(initialGraphData, currentId);
                    if (!parentEpic) break;
                    userContentNodes.add(parentEpic);
                    currentId = parentEpic;
                }

                const { nodes: descendants } = Graph.getAllDescendantsWithEdges(initialGraphData, issueNodeId);
                for (const id of descendants) {
                    userContentNodes.add(id);
                }
            }
        }
    }

    if ((filters.showUserCreatedEpics || filters.showUserCreatedIssues) && selectedMrTypes.length === 0) {
        filteredMrs = filteredMrs.filter((mr) => userContentNodes.has(`mr-${mr.id}`));
        filteredIssues = filteredIssues.filter((issue) => userContentNodes.has(`issue-${issue.id}`));
        filteredEpics = filteredEpics.filter((epic) => userContentNodes.has(`epic-${epic.id}`));
    }

    return {
        epics: filteredEpics,
        issues: filteredIssues,
        mergeRequests: filteredMrs,
    };
};

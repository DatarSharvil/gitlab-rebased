import { gql } from "graphql-request";

export const epicAuthoredWorkItemsQuery = gql`
    query EpicsAsWorkItemAuthor($fullPath: ID!, $username: String!, $after: String) {
        group(fullPath: $fullPath) {
            workItems(types: [EPIC], first: 100, after: $after, authorUsername: $username) {
                pageInfo {
                    hasNextPage
                    endCursor
                }
                nodes {
                    id
                    iid
                    title
                    __typename
                    workItemType {
                        name
                    }
                }
            }
        }
    }
`;

export const epicAssignedWorkItemsQuery = gql`
    query EpicsAsWorkItemAssignee($fullPath: ID!, $username: String!, $after: String) {
        group(fullPath: $fullPath) {
            workItems(types: [EPIC], first: 100, after: $after, assigneeUsernames: [$username]) {
                pageInfo {
                    hasNextPage
                    endCursor
                }
                nodes {
                    id
                    iid
                    title
                    __typename
                    workItemType {
                        name
                    }
                }
            }
        }
    }
`;

export const epicDetailsQuery = gql`
    query EpicInfo($fullPath: ID!, $iid: ID!) {
        group(fullPath: $fullPath) {
            epic(iid: $iid) {
                id
                iid
                createdAt
                updatedAt
                closedAt
                author {
                    username
                }
                labels {
                    nodes {
                        title
                    }
                }
                state
                descendantCounts {
                    closedEpics
                    closedIssues
                    openedEpics
                    openedIssues
                }
                descendantWeightSum {
                    closedIssuesTotal
                    openedIssuesTotal
                }
                title
                webUrl
                confidential
                description
                participants {
                    nodes {
                        username
                    }
                }
                healthStatus {
                    issuesAtRisk
                    issuesOnTrack
                    issuesNeedingAttention
                }
                ancestors {
                    nodes {
                        id
                        webUrl
                        title
                    }
                }
                group {
                    id
                    fullPath
                    visibility
                }
            }
        }
    }
`;

export const epicNotesQuery = gql`
    query EpicNotes($fullPath: ID!, $iid: ID!, $after: String) {
        group(fullPath: $fullPath) {
            epic(iid: $iid) {
                notes(filter: ONLY_COMMENTS, first: 100, after: $after) {
                    pageInfo {
                        hasNextPage
                        endCursor
                    }
                    nodes {
                        id
                        author {
                            username
                        }
                        body
                        createdAt
                    }
                }
            }
        }
    }
`;

export interface EpicWorkItem {
    id: string;
    iid: string;
    title: string;
    __typename: string;
    workItemType: {
        name: string;
    };
}

export interface EpicWorkItemsResponse {
    group: {
        workItems?: {
            pageInfo: {
                hasNextPage: boolean;
                endCursor: string;
            };
            nodes: EpicWorkItem[];
        };
    };
}

export interface EpicNote {
    id: string;
    author: {
        username: string;
    };
    body: string;
    createdAt: string;
}

export interface EpicNotesResponse {
    group: {
        epic: {
            notes?: {
                pageInfo: {
                    hasNextPage: boolean;
                    endCursor: string;
                };
                nodes?: EpicNote[];
            } | null;
        };
    };
}

export interface EpicAncestor {
    id: string;
    webUrl: string;
    title: string;
}

export interface Epic {
    id: string;
    iid: string;
    createdAt: string;
    updatedAt: string | null;
    closedAt: string | null;
    author: {
        username: string;
    };
    state: string;
    descendantCounts: {
        closedEpics: number;
        closedIssues: number;
        openedEpics: number;
        openedIssues: number;
    };
    descendantWeightSum: {
        closedIssuesTotal: string;
        openedIssuesTotal: string;
    };
    title: string;
    webUrl: string;
    confidential: boolean;
    description: string | null;
    participants: {
        nodes: {
            username: string;
        }[];
    };
    healthStatus: {
        issuesAtRisk: number;
        issuesOnTrack: number;
        issuesNeedingAttention: number;
    } | null;
    labels?: {
        nodes: {
            title: string;
        }[];
    };
    notes?: {
        nodes: EpicNote[];
    };
    ancestors: {
        nodes: EpicAncestor[];
    };
    group: {
        id: string;
        fullPath: string;
        visibility: "public" | "private";
    };
}

export interface EpicDetailsResponse {
    group: {
        epic: Epic;
    };
}

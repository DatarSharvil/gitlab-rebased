import { gql } from "graphql-request";

export interface EpicHierarchyQuery {
    groupPath: string;
    epicIid: string;
}

interface GroupFields {
    visibility: "private" | "public";
    name: string;
    fullPath: string;
    id: string;
}

export interface EpicIssueFields {
    id: string;
    iid: string;
    name: string;
    confidential: boolean;
    projectId: string;
}

interface EpicDetails {
    id: string;
    iid: string;
    title: string;
    confidential: boolean;
    webUrl: string;
    state: string;
    author: {
        username: string;
    };
    commenters: {
        nodes: {
            username: string;
        }[];
    };
    group: GroupFields;
    issues: {
        nodes: EpicIssueFields[];
    };
}

export interface EpicHierarchyResponse {
    group: {
        epic: EpicDetails & {
            ancestors: {
                nodes: EpicDetails[];
            };
        };
    };
}

export const query = gql`
    fragment GroupFields on Group {
        visibility
        name
        fullPath
        id
    }

    fragment IssueFields on EpicIssue {
        id
        iid
        name
        confidential
        projectId
    }

    fragment EpicDetails on Epic {
        id
        iid
        title
        confidential
        webUrl
        state
        author {
            username
        }
        commenters {
            nodes {
                username
            }
        }
        group {
            ...GroupFields
        }
        issues {
            nodes {
                ...IssueFields
            }
        }
    }

    query EpicHierarchy($groupPath: ID!, $epicIid: ID!) {
        group(fullPath: $groupPath) {
            epic(iid: $epicIid) {
                ...EpicDetails
                ancestors {
                    nodes {
                        ...EpicDetails
                    }
                }
            }
        }
    }
`;

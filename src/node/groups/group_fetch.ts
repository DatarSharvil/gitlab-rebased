import { gql } from "graphql-request";

export const userGroupsQuery = gql`
    query getUserGroups($username: String!, $after: String) {
        user(username: $username) {
            groupMemberships(after: $after) {
                pageInfo {
                    hasNextPage
                    endCursor
                }
                nodes {
                    id
                    accessLevel {
                        stringValue
                    }
                    group {
                        id
                        fullPath
                        visibility
                        parent {
                            id
                            fullPath
                            visibility
                        }
                    }
                }
            }
        }
    }
`;

export const groupParentQuery = gql`
    query getGroupParent($fullPath: ID!) {
        group(fullPath: $fullPath) {
            id
            fullPath
            visibility
            parent {
                id
                fullPath
                visibility
            }
        }
    }
`;

export interface GroupNode {
    id: string;
    fullPath: string;
    visibility: "public" | "private";
}

export interface GroupMembership {
    id: string;
    accessLevel: {
        stringValue: string;
    };
    group: GroupNode & {
        parent?: GroupNode;
    };
}

export interface UserGroupsResponse {
    user: {
        groupMemberships: {
            pageInfo: {
                hasNextPage: boolean;
                endCursor: string;
            };
            nodes: GroupMembership[];
        };
    };
}

export interface GroupParentResponse {
    group: GroupNode & {
        parent?: GroupNode;
    };
}

export interface UserGroupsQueryVariables {
    username: string;
    after?: string;
}

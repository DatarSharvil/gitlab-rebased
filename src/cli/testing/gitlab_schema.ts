import { buildSchema } from 'graphql';

const connection = (node: string): string => `
  type ${node}Connection {
    count: Int!
    nodes: [${node}!]!
    pageInfo: PageInfo!
  }
`;

const PAGED = 'first: Int, after: String';

const MERGE_REQUESTS = `(mergedAfter: Time, mergedBefore: Time, ${PAGED}): MergeRequestConnection`;

export const GITLAB_SCHEMA = buildSchema(`
  scalar Time

  enum NotesFilterType {
    ONLY_COMMENTS
  }

  enum IssueType {
    EPIC
  }

  type PageInfo {
    hasNextPage: Boolean!
    endCursor: String
  }

  type Query {
    user(username: String!): User
    users(usernames: [String!], ${PAGED}): UserConnection
    issues(
      authorUsername: String
      assigneeUsernames: [String!]
      createdAfter: Time
      createdBefore: Time
      updatedAfter: Time
      ${PAGED}
    ): IssueConnection
    project(fullPath: ID!): Project
    projects(ids: [ID!], ${PAGED}): ProjectConnection
    group(fullPath: ID!): Group
  }

  type User {
    id: ID
    username: String!
    name: String
    avatarUrl: String
    webUrl: String
    createdAt: Time
    bio: String
    groupCount: Int
    jobTitle: String
    organization: String
    groupMemberships(${PAGED}): GroupMemberConnection
    authoredMergeRequests${MERGE_REQUESTS}
    reviewRequestedMergeRequests${MERGE_REQUESTS}
    assignedMergeRequests${MERGE_REQUESTS}
    userAchievements(includeHidden: Boolean, ${PAGED}): UserAchievementConnection
    achievementCounts(${PAGED}): UserAchievementCountConnection
  }

  type UserAchievement {
    id: ID!
    createdAt: Time!
    showOnProfile: Boolean!
    achievement: Achievement!
  }

  type Achievement {
    id: ID!
    name: String!
    description: String
    avatarUrl: String
    namespace: Namespace
  }

  type Namespace {
    id: ID!
    fullPath: ID!
    visibility: String
  }

  type UserAchievementCount {
    count: Int!
    achievement: Achievement!
  }

  type GroupMember {
    group: Group
  }

  type Group {
    id: ID!
    fullPath: ID!
    visibility: String
    epic(iid: ID!): Epic
    epics(iids: [ID!], authorUsername: String, createdAfter: Time, createdBefore: Time, includeDescendantGroups: Boolean, ${PAGED}): EpicConnection
    workItems(types: [IssueType!], assigneeUsernames: [String!], createdAfter: Time, createdBefore: Time, ${PAGED}): WorkItemConnection
  }

  type Epic {
    id: ID!
    iid: ID!
    title: String
    createdAt: Time
    closedAt: Time
    state: String
    webUrl: String
    confidential: Boolean
    author: User
    labels(${PAGED}): LabelConnection
    group: Group
    notes(filter: NotesFilterType, ${PAGED}): NoteConnection
  }

  type WorkItem {
    id: ID!
    iid: ID!
    title: String
    createdAt: Time
  }

  type Project {
    id: ID!
    name: String
    fullPath: ID!
    visibility: String
    group: Group
    issue(iid: String!): Issue
    issues(iids: [String!], ${PAGED}): IssueConnection
    mergeRequest(iid: String!): MergeRequest
    mergeRequests(iids: [String!], ${PAGED}): MergeRequestConnection
    jobs: CiJobConnection
  }

  type Issue {
    id: ID!
    iid: String!
    title: String
    webUrl: String
    createdAt: Time
    closedAt: Time
    state: String
    confidential: Boolean
    projectId: String
    milestone: Milestone
    author: User
    assignees(${PAGED}): UserConnection
    weight: Int
    epic: Epic
    blockedByIssues(${PAGED}): IssueConnection
    labels(${PAGED}): LabelConnection
    notes(filter: NotesFilterType, ${PAGED}): NoteConnection
  }

  type MergeRequest {
    id: ID!
    iid: String!
    title: String
    webUrl: String
    createdAt: Time
    mergedAt: Time
    commitCount: Int
    diffStats: [DiffStats!]
    project: Project
    author: User
    reviewers(${PAGED}): UserConnection
    labels(${PAGED}): LabelConnection
    milestone: Milestone
    notes(filter: NotesFilterType, ${PAGED}): NoteConnection
    commits(${PAGED}): CommitConnection
    pipelines(${PAGED}): PipelineConnection
  }

  type DiffStats {
    additions: Int!
    deletions: Int!
    path: String!
  }

  type Milestone {
    title: String!
  }

  type Label {
    title: String!
  }

  type Note {
    internal: Boolean
    author: User
  }

  type Commit {
    author: User
  }

  type Pipeline {
    duration: Int
    status: String
    totalJobs: Int
    failedJobsCount: Int
  }

  type CiJob {
    id: ID!
  }

  ${[
    'User',
    'GroupMember',
    'Epic',
    'WorkItem',
    'Project',
    'Issue',
    'MergeRequest',
    'Label',
    'Note',
    'Commit',
    'Pipeline',
    'CiJob',
    'UserAchievement',
    'UserAchievementCount',
  ]
    .map(connection)
    .join('')}
`);

export function generateMockEpic(createdAt: string, openedIssues: number, closedIssues: number) {
  return {
    epicTypes: ["Authored" as const],
    id: Math.random().toString(),
    iid: Math.random().toString(),
    title: "Mock Epic",
    description: "Mock epic description",
    webUrl: "https://gitlab.com/group/epic",
    groupId: "group-123",
    groupFullPath: "group/subgroup",
    groupVisibility: "public" as const,
    private: false,
    createdAt,
    updatedAt: null,
    closedAt: null,
    state: "opened",
    confidential: false,
    authorUsername: "mock-user",
    participantUsernames: ["user1", "user2"],
    ancestors: [],
    labels: ["mock-label"],
    commentCounts: [
      {
        author: "user1",
        numberOfComments: 5
      }
    ],
    descendantCounts: {
      closedEpics: 0,
      closedIssues: closedIssues,
      openedEpics: 0,
      openedIssues: openedIssues
    },
    descendantWeightSum: {
      closedIssuesTotal: closedIssues * 2,
      openedIssuesTotal: openedIssues * 2
    },
    healthStatus: {
      issuesAtRisk: 0,
      issuesOnTrack: openedIssues,
      issuesNeedingAttention: 0
    }
  };
} 
export function generateMockIssue(createdAt: string, openedIssues: number, _: number) {
  return {
    issueTypes: ["Authored" as const],
    id: Math.random().toString(),
    iid: Math.random().toString(),
    issueId: Math.random().toString(),
    title: "Mock Issue",
    description: "Mock issue description", 
    webUrl: "https://gitlab.com/group/issue",
    projectId: "project-123",
    projectName: "Mock Project",
    projectFullPath: "group/project",
    projectVisibility: "public" as const,
    projectGroupId: "group-123",
    projectGroupFullPath: "group/subgroup",
    projectGroupVisibility: "public" as const,
    private: false,
    createdAt,
    updatedAt: null,
    closedAt: null,
    confidential: false,
    weight: 2,
    state: "opened",
    hasBlockingIssues: false,
    hasEpic: true,
    milestone: "v1.0",
    authorUsername: "mock-user",
    assigneeUsernames: ["user1", "user2"],
    labels: ["mock-label"],
    epicId: "epic-123",
    epicTitle: "Parent Epic",
    epicConfidential: false,
    blockedByIssues: [],
    commentCounts: [
      {
        author: "user1",
        numberOfComments: 5
      }
    ],
    timeSpentInMinutes: 120,
    timeEstimateInMinutes: 240,
    healthStatus: {
      issuesAtRisk: 0,
      issuesOnTrack: openedIssues,
      issuesNeedingAttention: 0
    }
  };
}
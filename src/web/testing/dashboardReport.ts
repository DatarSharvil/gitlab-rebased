import { CONTRIBUTION_ACTIONS } from '~/cli/contributions/contribution_bucketing';
import type { PublishedData } from '~/cli/published_files';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import { AWARDS, ON_GITLAB_COM } from '../figures/achievementFixtures';

type MergeRequests = PublishedData['authored_merge_requests'];
type PublicMergeRequest = MergeRequests['publicMergeRequests'][number];
type PrivateMergeRequest = MergeRequests['privateMergeRequests'][number];
type Reviewed = PublishedData['reviewed_merge_requests'];
type Issues = PublishedData['issues'];
type Epics = PublishedData['epics'];
type Contributions = NonNullable<PublishedData['contributions']>;

const YEAR = 2026;

const READER = 'rebased-demo';

const PEOPLE = ['mkhalil', 'jbrennan', 'lena.hoffmann', 'samuel.adeyemi', 'hana.sato', 'rpatel', 'ezhang', 'fdubois'];

const PROJECTS = [
  { name: 'gitlab-rebased', files: ['src/web/dashboard/Card.vue', 'src/cli/gather.ts', 'doc/WebApp.md'] },
  { name: 'gitlab', files: ['app/models/merge_request.rb', 'app/assets/javascripts/diffs/store.js', 'db/schema.rb'] },
  { name: 'gitlab-ui', files: ['src/components/base/button/button.vue', 'src/scss/utilities.scss'] },
  { name: 'gitlab-docs', files: ['content/index.md', 'layouts/default.html', 'Rakefile'] },
  { name: 'gitaly', files: ['internal/git/repository.go', 'internal/git/repository_test.go'] },
].map(({ name, files }, at) => ({ id: `gid://gitlab/Project/${at + 1}`, name, fullPath: `gitlab-org/${name}`, files }));

const LABELS = ['frontend', 'backend', 'documentation', 'bug', 'feature', 'maintenance'];

const HOURS_TO_MERGE = [0.5, 3, 9, 20, 46, 120, 300];

const iso = (ms: number) => new Date(ms).toISOString();

const dayIn = (at: number, hour = 9 + (at % 9)) =>
  Date.UTC(YEAR, (at * 5) % 12, 1 + ((at * 7) % 27), hour, (at * 13) % 60);

const times = <T>(count: number, make: (at: number) => T): T[] => Array.from({ length: count }, (_, at) => make(at));

const projectOf = (at: number) => PROJECTS[at % PROJECTS.length];

const someone = (at: number) => PEOPLE[at % PEOPLE.length];

const statisticsOf = (at: number) => {
  const createdAt = dayIn(at);
  const hours = HOURS_TO_MERGE[at % HOURS_TO_MERGE.length];
  const merged = at % 9 !== 4;
  const pipelineCount = 1 + (at % 4);
  const failed = at % 3 === 0 ? 1 : 0;

  return {
    projectId: projectOf(at).id,
    createdAt: iso(createdAt),
    mergedAt: merged ? iso(createdAt + hours * 3_600_000) : null,
    mergeDurationSeconds: merged ? hours * 3600 : null,
    totalLinesAdded: 12 + ((at * 37) % 480),
    totalLinesDeleted: 3 + ((at * 23) % 210),
    commitCount: 1 + (at % 5),
    pipelineCount,
    pipelineDuration: 420 * (1 + (at % 6)),
    jobCount: 8 + (at % 7) * 3,
    failedJobCount: failed,
    pipelineStatusCounts: [
      { status: 'SUCCESS', count: pipelineCount - failed },
      ...(failed ? [{ status: 'FAILED', count: failed }] : []),
    ],
  };
};

const publicMergeRequest = (at: number, author: string, reviewers: string[]): PublicMergeRequest => {
  const project = projectOf(at);
  const statistics = statisticsOf(at);
  const files = project.files.slice(0, 1 + (at % project.files.length));

  return {
    ...statistics,
    private: false,
    projectVisibility: 'public',
    fileTypeCounts: files.map((path) => ({ extension: path.split('.').at(-1) ?? '', count: 1 })),
    commentCounts: [
      { author: someone(at + 1), numberOfComments: 1 + ((at * 3) % 7) },
      { author: someone(at + 3), numberOfComments: 1 + (at % 4) },
    ],
    commitCounts: [
      { author, numberOfCommits: statistics.commitCount },
      { author: someone(at + (author === READER ? 2 : 5)), numberOfCommits: 1 + (at % 3) },
    ],
    milestone: `18.${(at * 5) % 12}`,
    iid: String(100 + at),
    title: `${['Teach', 'Fix', 'Speed up', 'Document', 'Tidy'][at % 5]} the ${project.name} ${LABELS[at % LABELS.length]} path`,
    webUrl: `${ON_GITLAB_COM}/${project.fullPath}/-/merge_requests/${100 + at}`,
    projectName: project.name,
    projectFullPath: project.fullPath,
    diffStats: files.map((path, file) => ({
      path,
      additions: 4 + (((at + file) * 17) % 160),
      deletions: (at * 11) % 60,
    })),
    authorUsername: author,
    reviewerUsernames: reviewers,
    labels: [LABELS[at % LABELS.length]],
  };
};

const privateMergeRequest = (at: number): PrivateMergeRequest => ({
  ...statisticsOf(at),
  private: true,
  milestone: null,
});

const mergeRequests = (
  made: number,
  kept: number,
  author: (at: number) => string,
  reviewers: (at: number) => string[],
): MergeRequests => ({
  publicMergeRequests: times(made, (at) => publicMergeRequest(at, author(at), reviewers(at))),
  privateMergeRequests: times(kept, (at) => privateMergeRequest(made + at)),
});

const approved = ({ mergedAt, createdAt }: { mergedAt?: string | null; createdAt: string }) => ({
  approvedAt: mergedAt ?? iso(Date.parse(createdAt) + 86_400_000),
});

const reviewed: Reviewed = (() => {
  const { publicMergeRequests, privateMergeRequests } = mergeRequests(
    44,
    14,
    (at) => someone(at * 3),
    () => [READER],
  );

  return {
    publicMergeRequests: publicMergeRequests.map((mr) => ({ ...mr, ...approved(mr) })),
    privateMergeRequests: privateMergeRequests.map((mr) => ({ ...mr, ...approved(mr) })),
  };
})();

const ISSUE_TYPES: ('Authored' | 'Assigned')[][] = [['Authored', 'Assigned'], ['Authored'], ['Assigned']];

const issueShared = (at: number) => {
  const createdAt = dayIn(at + 3);
  const closed = at % 3 !== 0;

  return {
    issueTypes: ISSUE_TYPES[at % ISSUE_TYPES.length],
    projectId: projectOf(at).id,
    createdAt: iso(createdAt),
    closedAt: closed ? iso(createdAt + (2 + (at % 20)) * 86_400_000) : null,
    weight: at % 5 === 0 ? null : 1 + (at % 5),
    state: closed ? 'closed' : 'opened',
    hasBlockingIssues: at % 7 === 0,
    hasEpic: at % 4 === 1,
    commentCount: (at * 3) % 11,
  };
};

const issues: Issues = {
  publicIssues: times(26, (at) => {
    const project = projectOf(at);

    return {
      ...issueShared(at),
      private: false,
      commentCounts: [{ author: someone(at + 2), numberOfComments: 1 + (at % 5) }],
      milestone: at % 3 ? `18.${(at * 5) % 12}` : null,
      confidential: false,
      iid: String(400 + at),
      id: `gid://gitlab/Issue/${400 + at}`,
      title: `${['Charts', 'Search', 'Sign-in', 'Pipelines'][at % 4]} ${['are slow', 'need a label', 'break on Safari'][at % 3]}`,
      webUrl: `${ON_GITLAB_COM}/${project.fullPath}/-/issues/${400 + at}`,
      projectName: project.name,
      projectFullPath: project.fullPath,
      authorUsername: at % 2 ? READER : someone(at),
      labels: [LABELS[at % LABELS.length], LABELS[(at + 2) % LABELS.length]],
    };
  }),
  privateIssues: times(9, (at) => ({
    ...issueShared(26 + at),
    private: true,
    issueId: `gid://gitlab/Issue/${900 + at}`,
    milestone: null,
  })),
};

const epicShared = (at: number) => {
  const createdAt = dayIn(at * 2 + 1);
  const closed = at % 2 === 1;

  return {
    epicTypes: ISSUE_TYPES[at % ISSUE_TYPES.length],
    id: `gid://gitlab/Epic/${60 + at}`,
    groupId: 'gid://gitlab/Group/9970',
    createdAt: iso(createdAt),
    closedAt: closed ? iso(createdAt + 40 * 86_400_000) : null,
    state: closed ? 'closed' : 'opened',
    commentCount: 2 + ((at * 5) % 9),
  };
};

const epics: Epics = {
  publicEpics: times(7, (at) => ({
    ...epicShared(at),
    private: false,
    commentCounts: [{ author: someone(at + 4), numberOfComments: 2 + (at % 3) }],
    confidential: false,
    title: `${['Dashboard', 'Service', 'Run'][at % 3]} for ${YEAR + 1}`,
    webUrl: `${ON_GITLAB_COM}/groups/gitlab-org/-/epics/${60 + at}`,
    groupFullPath: 'gitlab-org',
    labels: [LABELS[at % LABELS.length]],
  })),
  privateEpics: times(2, (at) => ({ ...epicShared(7 + at), private: true })),
};

const ACTIVE_DAYS = times(365, (day) => day).filter((day) => (day * 7) % 10 < 6);

const contributions: Contributions = {
  publicContributions: ACTIVE_DAYS.flatMap((day) =>
    times(1 + ((day * 3) % 5), (at) => {
      const project = projectOf(day + at);

      return {
        createdAt: iso(Date.UTC(YEAR, 0, 1 + day, 8 + ((day + at * 4) % 11), (day * 7) % 60)),
        action: CONTRIBUTION_ACTIONS[(day + at * 2) % CONTRIBUTION_ACTIONS.length],
        projectId: project.id,
        projectName: project.name,
        projectFullPath: project.fullPath,
      };
    }),
  ),
  privateContributions: ACTIVE_DAYS.filter((day) => day % 4 === 0).map((day) => ({
    createdAt: iso(Date.UTC(YEAR, 0, 1 + day, 20, 15)),
    action: day % 8 ? 'pushed' : 'commented',
  })),
};

export const DASHBOARD_YEAR = String(YEAR);

export const DASHBOARD_REPORT: PublishedData = {
  run_capabilities: EVERY_CAPABILITY,
  user_info: {
    id: 'gid://gitlab/User/4242',
    username: READER,
    name: 'Rebased Demo',
    avatarUrl: null,
    webUrl: `${ON_GITLAB_COM}/${READER}`,
    joinedAt: '2019-03-01T09:00:00Z',
    bio: '',
  },
  authored_merge_requests: mergeRequests(
    38,
    12,
    () => READER,
    (at) => [someone(at + 2), someone(at + 5)],
  ),
  reviewed_merge_requests: reviewed,
  assigned_merge_requests: mergeRequests(
    18,
    5,
    (at) => (at % 3 ? READER : someone(at + 6)),
    (at) => [someone(at)],
  ),
  issues,
  epics,
  contributions,
  awards: AWARDS.contributor,
};

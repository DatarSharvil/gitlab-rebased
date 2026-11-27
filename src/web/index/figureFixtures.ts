import type { z } from 'zod';
import type { ContributionAction } from '~/cli/contributions/contribution_bucketing';
import type { userInfoSchema } from '~/cli/user_info/user_schema';
import { ON_GITLAB_COM } from '../figures/achievementFixtures';
import { type StoryFigures, type StorySources, storyFigures } from './storyFigures';
import { storyYear } from './storyYear';

export const FIXTURE_YEAR = '2026';

export const READ_ON = new Date('2027-01-01T00:00:00Z');

export const FIXTURE_INSTANCE = 'https://gitlab.example';

type UserInfo = z.infer<typeof userInfoSchema>;

type Sources = Omit<StorySources, 'username' | 'joinedAt'>;

export interface StoryFixture {
  subject: UserInfo;
  sources: Sources;
  figures: StoryFigures;
}

interface ReadersYear {
  opened: number;
  lines?: { added: number; deleted: number };
  shrinking?: number;
  merged: Record<string, number>;
  mergedPrivately?: number[];
  mergedByMonth: number[];
  firstMergedOn: string;
  hoursToMerge: { fastest: number; usual: number };
  longestOpenDays: number;
  reviewedByMonth: number[];
  streak: { from: string; days: number; usual: number };
  otherActiveDays?: number;
  coauthors: number;
  comments: Record<string, number>;
  duoReviewed?: number;
  issues?: number;
  commented?: number;
  pipelines?: { most: number; failed: number };
  discussedBy?: Record<string, number>;
  openIssue?: { comments: number; private?: true };
}

const HOUR_MS = 3_600_000;

const DAY_MS = 24 * HOUR_MS;

const noon = (day: string) => Date.parse(`${day}T12:00:00Z`);

const iso = (ms: number) => new Date(ms).toISOString();

const dayOf = (ms: number) => iso(ms).slice(0, 10);

const monthOf = (index: number) => `${FIXTURE_YEAR}-${String(index + 1).padStart(2, '0')}`;

const repeated = <T>(count: number, value: T): T[] => Array.from({ length: count }, () => value);

const byMonth = (counts: number[]) => counts.flatMap((count, month) => repeated(count, month));

const activeDays = ({ from, days, usual }: ReadersYear['streak'], others = 0): string[] => {
  const run = (start: number, length: number) => Array.from({ length }, (_, day) => dayOf(start + day * DAY_MS));
  const after = noon(from) + (days + 1) * DAY_MS;
  const streaks = [
    ...run(noon(from), days),
    ...(usual < days ? [...run(after, usual), ...run(after + (usual + 1) * DAY_MS, usual)] : []),
  ];
  const near = new Set(streaks.flatMap((day) => [-1, 0, 1].map((step) => dayOf(noon(day) + step * DAY_MS))));
  const weekdays = run(noon(`${FIXTURE_YEAR}-01-01`), 364).filter(
    (day) => ![0, 6].includes(new Date(noon(day)).getUTCDay()) && !near.has(day),
  );
  if (others > weekdays.length)
    throw new Error(`${others} other active days, ${weekdays.length} weekdays to hold them`);
  return [
    ...streaks,
    ...Array.from({ length: others }, (_, at) => weekdays[Math.floor((at * weekdays.length) / others)]),
  ];
};

const NO_LINES = { totalLinesAdded: 0, totalLinesDeleted: 0 };

const FEW_PIPELINES = { pipelineCount: 2, failedJobCount: 0 };

const commentsBy = (comments: Record<string, number>) =>
  Object.entries(comments).map(([author, numberOfComments]) => ({ author, numberOfComments }));

const DUO = 'gitlabduo';

const projectAt = (key: string) => {
  const path = key.includes('/') ? key : `gitlab-org/${key}`;
  return { projectId: key, projectName: path.slice(path.lastIndexOf('/') + 1), projectFullPath: path };
};

const publicProject = (key: string) => {
  const project = projectAt(key);
  return {
    ...project,
    title: `Ship the next piece of ${project.projectName}`,
    webUrl: `${FIXTURE_INSTANCE}/${project.projectFullPath}/-/merge_requests/1`,
    reviewerUsernames: [],
    commitCounts: [],
    commentCounts: [],
  };
};

const ISSUE = { createdAt: `${FIXTURE_YEAR}-05-12T12:00:00Z`, closedAt: null, state: 'opened', commentCount: 0 };

const sourcesOf = (year: ReadersYear): Sources => {
  const projects = [
    ...Object.entries(year.merged).flatMap(([name, count]) => repeated(count, publicProject(name))),
    ...(year.mergedPrivately ?? []).flatMap((count, index) => repeated(count, { projectId: `private-${index}` })),
  ];
  const months = byMonth(year.mergedByMonth);
  if (months.length !== projects.length)
    throw new Error(`${months.length} merges by month, ${projects.length} by project`);
  const { fastest, usual } = year.hoursToMerge;
  const merged = months.map((month, index) => {
    const mergedAt = noon(index === 0 ? year.firstMergedOn : `${monthOf(month)}-28`);
    const hours = index === projects.length - 1 ? year.longestOpenDays * 24 : index === 0 ? fastest : usual;
    const pipelines = index === 1 && year.pipelines;
    return {
      ...projects[index],
      ...NO_LINES,
      ...(pipelines ? { pipelineCount: pipelines.most, failedJobCount: pipelines.failed } : FEW_PIPELINES),
      createdAt: iso(mergedAt - hours * HOUR_MS),
      mergedAt: iso(mergedAt),
    };
  });
  const opened = repeated(year.opened - merged.length, {
    ...publicProject('drafts'),
    ...NO_LINES,
    ...FEW_PIPELINES,
    createdAt: `${FIXTURE_YEAR}-06-15T12:00:00Z`,
    mergedAt: null,
  });
  const [first, ...rest] = [...merged, ...opened]
    .filter((mr) => 'projectName' in mr)
    .map((mr, index) => (index < (year.duoReviewed ?? 0) ? { ...mr, reviewerUsernames: [DUO] } : mr));
  const shrinking = year.shrinking ?? 0;
  const commenters = Object.keys(year.comments);
  const coauthors = Array.from({ length: year.coauthors }, (_, index) => commenters[index] ?? `coauthor-${index}`);
  const open = year.openIssue && {
    ...ISSUE,
    createdAt: `${FIXTURE_YEAR}-04-02T12:00:00Z`,
    commentCount: year.openIssue.comments,
  };

  return {
    authoredMergeRequests: {
      publicMergeRequests: [
        {
          ...first,
          totalLinesAdded: year.lines?.added ?? 0,
          totalLinesDeleted: (year.lines?.deleted ?? 0) - shrinking,
          commitCounts: coauthors.map((author) => ({ author })),
          commentCounts: commentsBy(year.comments),
        },
        ...rest
          .map((mr, index) => (index < shrinking ? { ...mr, totalLinesDeleted: 1 } : mr))
          .map((mr, index) =>
            index === 1 && year.discussedBy ? { ...mr, commentCounts: commentsBy(year.discussedBy) } : mr,
          ),
      ],
      privateMergeRequests: merged.filter((mr) => !('projectName' in mr)),
    },
    reviewedMergeRequests: {
      publicMergeRequests: [],
      privateMergeRequests: byMonth(year.reviewedByMonth).map((month) => ({
        createdAt: `${monthOf(month)}-15T12:00:00Z`,
      })),
    },
    issues: {
      publicIssues:
        open && !year.openIssue?.private
          ? [
              {
                ...open,
                title: 'Rethink how a runner picks its next job',
                webUrl: `${FIXTURE_INSTANCE}/gitlab-org/gitlab-rebased/-/issues/1`,
                commentCounts: [],
              },
            ]
          : [],
      privateIssues: [...repeated(year.issues ?? 0, ISSUE), ...(open && year.openIssue?.private ? [open] : [])],
    },
    epics: { publicEpics: [], privateEpics: [] },
    contributions: {
      publicContributions: activeDays(year.streak, year.otherActiveDays).map((day) => ({
        createdAt: `${day}T12:00:00Z`,
        action: 'pushed',
        ...projectAt(Object.keys(year.merged)[0] ?? 'handbook'),
      })),
      privateContributions: repeated(year.commented ?? 0, {
        createdAt: `${year.streak.from}T15:00:00Z`,
        action: 'commented' as const,
      }),
    },
  };
};

const fixture = (subject: UserInfo, sources: Sources, diffStats = true) => ({
  subject,
  sources,
  figures: storyFigures(
    storyYear(
      { ...sources, username: subject.username, joinedAt: subject.joinedAt },
      FIXTURE_YEAR,
      { diffStats },
      READ_ON,
    ),
  ),
});

const reader = (subject: UserInfo, year: ReadersYear): StoryFixture =>
  fixture(subject, sourcesOf(year), year.lines !== undefined);

export const linesWithheld = ({ subject, sources }: StoryFixture): StoryFixture => fixture(subject, sources, false);

export const withAwards = (
  { subject, sources }: StoryFixture,
  awards: Sources['awards'],
  instanceUrl: string,
): StoryFixture => fixture(subject, { ...sources, awards, instanceUrl });

const AVATAR =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23fc6d26'/%3E%3Ccircle cx='32' cy='26' r='12' fill='%23fff'/%3E%3Crect x='14' y='42' width='36' height='22' rx='11' fill='%23fff'/%3E%3C/svg%3E";

const subject = (id: string, username: string, name: string, joinedAt: string): UserInfo => ({
  id,
  username,
  name,
  avatarUrl: AVATAR,
  webUrl: `${FIXTURE_INSTANCE}/${username}`,
  joinedAt,
  bio: '',
});

const GUARDIAN: ReadersYear = {
  opened: 39,
  lines: { added: 2289, deleted: 1418 },
  merged: {
    'gitlab-rebased': 18,
    gitlab: 5,
    'gitlab-ui': 3,
    'gitlab-docs': 2,
    'gitlab-svgs': 2,
    'gitlab-development-kit': 1,
    handbook: 1,
    pajamas: 1,
    'pajamas-adoption-scanner': 1,
  },
  mergedByMonth: [2, 3, 8, 4, 3, 2, 1, 3, 4, 2, 1, 1],
  firstMergedOn: '2026-01-08',
  hoursToMerge: { fastest: 0.8, usual: 22.08 },
  longestOpenDays: 23.4,
  reviewedByMonth: [8, 9, 6, 11, 10, 7, 12, 9, 8, 10, 8, 5],
  streak: { from: '2026-03-02', days: 14, usual: 2 },
  otherActiveDays: 92,
  coauthors: 22,
  comments: {
    mkhalil: 64,
    jbrennan: 51,
    'lena.hoffmann': 38,
    'samuel.adeyemi': 27,
    'hana.sato': 22,
    rpatel: 17,
    ezhang: 12,
    fdubois: 8,
    olarsen: 5,
  },
};

export const FIXTURES = {
  minimum: reader(subject('101', 'ines.okafor', 'Inès Okafor', '2026-09-14T08:12:00Z'), {
    opened: 1,
    lines: { added: 14, deleted: 3 },
    merged: { handbook: 1 },
    mergedByMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0],
    firstMergedOn: '2026-10-02',
    hoursToMerge: { fastest: 26.4, usual: 26.4 },
    longestOpenDays: 1.1,
    reviewedByMonth: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    streak: { from: '2026-10-02', days: 1, usual: 1 },
    coauthors: 1,
    comments: { jbrennan: 1 },
  }),
  sparse: reader(
    { ...subject('102', 'tkowalczyk', 'Tomasz Kowalczyk', '2021-02-03T14:40:00Z'), avatarUrl: null },
    {
      opened: 23,
      merged: { 'gitlab-docs': 8, gitlab: 4 },
      mergedPrivately: [5, 4],
      mergedByMonth: [1, 2, 1, 2, 5, 3, 1, 2, 1, 2, 1, 0],
      firstMergedOn: '2026-01-20',
      hoursToMerge: { fastest: 4.5, usual: 38.4 },
      longestOpenDays: 18.2,
      reviewedByMonth: [3, 2, 4, 1, 2, 5, 3, 4, 2, 3, 2, 0],
      streak: { from: '2026-05-11', days: 6, usual: 1 },
      coauthors: 0,
      comments: {},
    },
  ),
  maximum: reader(
    subject(
      '103',
      'maximiliana.konstantinopoulou',
      'Maximiliana Alexandrovna Konstantinopoulou-Wetherington',
      '2014-06-21T10:05:00Z',
    ),
    {
      opened: 1412,
      lines: { added: 412880, deleted: 198340 },
      merged: {
        'frontend-platform-design-system-component-library-migration-tooling': 590,
        gitlab: 214,
        'omnibus-gitlab': 96,
        'gitlab-ui': 71,
        gitaly: 58,
        charts: 44,
        'gitlab-svgs': 28,
        'gitlab-development-kit': 25,
        pajamas: 22,
        'gitlab-docs': 18,
        'gitlab-qa': 15,
        'gitlab-shell': 13,
        'gitlab-pages': 12,
        'gitlab-runner': 11,
        'gitlab-workhorse': 10,
        'container-registry': 9,
        cng: 8,
        'release-tools': 8,
        'eslint-plugin': 7,
        'gitlab-styles': 7,
        'gitlab-agent': 6,
        'stylelint-config': 6,
        'gitlab-exporter': 5,
        labkit: 5,
        'labkit-ruby': 5,
        'customers-gitlab-com': 4,
        handbook: 4,
        'triage-ops': 4,
        'www-gitlab-com': 4,
        'gitlab-elasticsearch-indexer': 3,
        'gitlab-environment-toolkit': 3,
        'gitlab-mail_room': 3,
        'gitlab-sshd': 3,
        'gitlab-zoekt-indexer': 3,
        'pajamas-adoption-scanner': 3,
        'gitlab-browser-extension': 2,
        'gitlab-cli': 2,
        'gitlab-dangerfiles': 2,
        'gitlab-housekeeper': 2,
        'gitlab-language-server': 2,
        'gitlab-license-db': 2,
        'gitlab-org-triage': 2,
        'gitlab-sbom-generator': 2,
        'gitlab-vscode-extension': 2,
        'gitlab-web-ide': 2,
        'analyzers-common': 1,
        'auto-build-image': 1,
        'auto-deploy-image': 1,
        'cluster-integration': 1,
        dast: 1,
        gemnasium: 1,
        'gitlab-chronic-duration': 1,
        'gitlab-ci-utils': 1,
        'gitlab-markup': 1,
        'kubernetes-agent-proxy': 1,
        'license-finder': 1,
        'secret-detection': 1,
        'secure-binaries': 1,
        semgrep: 1,
        'terraform-images': 1,
      },
      mergedByMonth: [104, 121, 186, 118, 112, 109, 97, 103, 124, 116, 98, 74],
      firstMergedOn: '2026-01-02',
      hoursToMerge: { fastest: 0.2, usual: 11.76 },
      longestOpenDays: 188.6,
      reviewedByMonth: [71, 80, 62, 77, 85, 90, 66, 58, 83, 79, 81, 71],
      streak: { from: '2026-02-02', days: 97, usual: 4 },
      coauthors: 342,
      comments: {
        'alexander.vandenberghe-montgomery': 412,
        'cristina.fernandez-rodriguez': 368,
        'oluwaseun.adebayo-williams': 301,
        'nikolaos.papadopoulos': 274,
        'jean-baptiste.lefevre': 233,
        'siobhan.mcgillicuddy': 198,
        'venkatasubramanian.r': 176,
        'katarzyna.wisniewska': 151,
        'bartholomew.featherstonehaugh': 129,
      },
    },
  ),
  guardian: reader(subject('104', 'priya.raman', 'Priya Raman', '2019-04-02T09:00:00Z'), GUARDIAN),
  mentor: reader(subject('105', 'samuel.adeyemi', 'Samuel Adeyemi', '2017-11-20T16:30:00Z'), {
    opened: 72,
    lines: { added: 7140, deleted: 4980 },
    merged: {
      gitlab: 35,
      'gitlab-qa': 7,
      'omnibus-gitlab': 5,
      'gitlab-docs': 4,
      'gitlab-development-kit': 3,
      'customers-gitlab-com': 2,
      gitaly: 2,
      'gitlab-shell': 2,
      'gitlab-pages': 1,
      'gitlab-styles': 1,
      handbook: 1,
      'labkit-ruby': 1,
      'release-tools': 1,
      'triage-ops': 1,
    },
    mergedByMonth: [4, 5, 6, 5, 7, 11, 3, 4, 6, 6, 5, 4],
    firstMergedOn: '2026-01-06',
    hoursToMerge: { fastest: 1.2, usual: 30 },
    longestOpenDays: 61.3,
    reviewedByMonth: [9, 11, 8, 12, 10, 7, 13, 9, 11, 10, 10, 8],
    streak: { from: '2026-06-01', days: 19, usual: 2 },
    otherActiveDays: 127,
    coauthors: 130,
    comments: {
      'diego.morales': 88,
      'priya.raman': 72,
      akowalski: 59,
      tnguyen: 41,
      mbianchi: 33,
      jokafor: 26,
      'lena.hoffmann': 19,
      rsilva: 14,
      kmurphy: 9,
    },
  }),
  engine: reader(subject('106', 'lena.hoffmann', 'Lena Hoffmann', '2018-08-07T07:45:00Z'), {
    opened: 260,
    lines: { added: 38215, deleted: 24960 },
    merged: {
      gitaly: 114,
      gitlab: 38,
      'gitlab-shell': 21,
      'gitaly-benchmarks': 14,
      'omnibus-gitlab': 11,
      charts: 9,
      'gitlab-development-kit': 8,
      git: 7,
      labkit: 6,
      'gitlab-docs': 5,
      'release-tools': 4,
      'gitlab-qa': 3,
      'container-registry': 2,
      'gitlab-workhorse': 2,
      cng: 1,
      'gitlab-agent': 1,
      'gitlab-exporter': 1,
      'gitlab-pages': 1,
      'gitlab-runner': 1,
      handbook: 1,
      'labkit-ruby': 1,
    },
    mergedByMonth: [14, 16, 19, 21, 22, 18, 20, 24, 34, 27, 20, 16],
    firstMergedOn: '2026-01-05',
    hoursToMerge: { fastest: 0.4, usual: 9.61 },
    longestOpenDays: 47.8,
    reviewedByMonth: [10, 12, 11, 13, 12, 10, 14, 9, 12, 13, 14, 11],
    streak: { from: '2026-08-24', days: 41, usual: 3 },
    otherActiveDays: 123,
    coauthors: 63,
    comments: {
      jchen: 143,
      pwagner: 121,
      'samuel.adeyemi': 97,
      anovak: 76,
      'priya.raman': 58,
      hkim: 44,
      mrossi: 31,
      tberg: 22,
      ylevi: 15,
    },
  }),
  pioneer: reader(subject('107', 'hana.sato', 'Hana Sato', '2022-01-10T01:20:00Z'), {
    opened: 64,
    lines: { added: 18420, deleted: 3105 },
    merged: {
      'gitlab-ui': 27,
      gitlab: 14,
      pajamas: 8,
      'gitlab-svgs': 5,
      'eslint-plugin': 3,
      'gitlab-docs': 1,
      'stylelint-config': 1,
    },
    mergedByMonth: [6, 12, 7, 5, 4, 6, 3, 2, 5, 4, 3, 2],
    firstMergedOn: '2026-01-12',
    hoursToMerge: { fastest: 2.1, usual: 26.4 },
    longestOpenDays: 34.6,
    reviewedByMonth: [3, 2, 4, 6, 5, 3, 7, 1, 2, 3, 3, 2],
    streak: { from: '2026-02-09', days: 11, usual: 2 },
    otherActiveDays: 115,
    coauthors: 18,
    comments: {
      'priya.raman': 46,
      mkhalil: 35,
      ychen: 27,
      'aoife.byrne': 19,
      lmartin: 14,
      dpark: 10,
      sorensen: 7,
      gbianchi: 4,
      wtanaka: 2,
    },
  }),
  refactorer: reader(subject('108', 'diego.morales', 'Diego Morales', '2016-05-30T19:10:00Z'), {
    opened: 58,
    lines: { added: 4210, deleted: 9876 },
    shrinking: 30,
    merged: {
      gitlab: 29,
      'omnibus-gitlab': 9,
      'gitlab-qa': 7,
      'gitlab-development-kit': 5,
      'gitlab-styles': 3,
      'gitlab-docs': 1,
    },
    mergedByMonth: [3, 4, 5, 4, 5, 3, 2, 4, 6, 5, 9, 4],
    firstMergedOn: '2026-01-14',
    hoursToMerge: { fastest: 3.2, usual: 40.8 },
    longestOpenDays: 72.4,
    reviewedByMonth: [2, 3, 4, 2, 3, 5, 4, 1, 2, 3, 2, 2],
    streak: { from: '2026-11-02', days: 9, usual: 2 },
    otherActiveDays: 107,
    coauthors: 15,
    comments: {
      'samuel.adeyemi': 39,
      cwright: 31,
      fhaddad: 24,
      lnovak: 18,
      pgarcia: 13,
      'aoife.byrne': 9,
      mstone: 6,
      jlindqvist: 4,
      tobrien: 2,
    },
  }),
  artisan: reader(subject('109', 'aoife.byrne', 'Aoife Byrne', '2020-10-12T11:55:00Z'), {
    opened: 47,
    lines: { added: 2340, deleted: 1120 },
    merged: { 'gitlab-runner': 20, 'python-gitlab': 12, 'gitlab-docs': 6, cng: 4, 'gitlab-ci-utils': 3 },
    mergedByMonth: [3, 4, 5, 7, 4, 3, 2, 3, 4, 4, 3, 3],
    firstMergedOn: '2026-01-09',
    hoursToMerge: { fastest: 1.9, usual: 28.8 },
    longestOpenDays: 29.5,
    reviewedByMonth: [2, 3, 2, 1, 3, 4, 3, 2, 3, 2, 2, 2],
    streak: { from: '2026-04-13', days: 8, usual: 2 },
    otherActiveDays: 98,
    coauthors: 12,
    comments: {
      'hana.sato': 28,
      rmeyer: 21,
      kdoyle: 16,
      nsingh: 12,
      'diego.morales': 8,
      evasquez: 6,
      bholm: 4,
      cfarrell: 3,
      zali: 1,
    },
  }),
} satisfies Record<string, StoryFixture>;

const guardianWith = (year: Partial<ReadersYear>): StoryFigures =>
  reader(FIXTURES.guardian.subject, { ...GUARDIAN, ...year }).figures;

export const EDGE_CASES = {
  nothingMerged: guardianWith({ merged: {}, mergedByMonth: repeated(12, 0) }),
  fewDays: guardianWith({ otherActiveDays: 0 }),
} satisfies Record<string, StoryFigures>;

export const DUO_CASES = {
  once: guardianWith({ duoReviewed: 1 }),
  reviewed: guardianWith({ duoReviewed: 12 }),
  heavy: guardianWith({
    merged: { gitlab: 140 },
    mergedByMonth: [12, 12, 12, 12, 12, 12, 12, 12, 11, 11, 11, 11],
    duoReviewed: 140,
  }),
} satisfies Record<string, StoryFigures>;

const CROWD_GROUPS = ['atlas', 'harbor', 'orbit', 'quarry'] as const;

const CROWDED = Object.fromEntries([
  ['atlas/lighthouse', 60],
  ...Array.from({ length: 41 }, (_, i) => [
    `${CROWD_GROUPS[i % CROWD_GROUPS.length]}/${i === 2 || i === 9 ? 'toolkit' : `service-${i + 1}`}`,
    41 - i,
  ]),
]);

export const COMPLEX_CASES = {
  linked: guardianWith({ issues: 84, commented: 54 }),
  crowded: guardianWith({ merged: CROWDED, mergedByMonth: [...repeated(9, 77), ...repeated(3, 76)] }),
} satisfies Record<string, StoryFigures>;

export const MOMENT_CASES = {
  public: guardianWith({
    longestOpenDays: 41.2,
    pipelines: { most: 23, failed: 4 },
    discussedBy: { 'priya.raman': 7, mkhalil: 6, jbrennan: 4 },
    openIssue: { comments: 31 },
  }),
  private: guardianWith({
    merged: { 'gitlab-rebased': 1 },
    mergedPrivately: [33],
    longestOpenDays: 41.2,
    pipelines: { most: 23, failed: 0 },
    openIssue: { comments: 31, private: true },
  }),
} satisfies Record<string, StoryFigures>;

export const BEACON_CASES = {
  single: guardianWith({ merged: { 'gitlab-rebased': 29, gitlab: 5 } }),
} satisfies Record<string, StoryFigures>;

const JOURNEY_GROUP = 'gitlab-org/achievements';
const TEAM_GROUP = 'pajamas/awards';
const SELF_MANAGED = 'https://gitlab.example';

const awarded = (name: string, month: number, times = 1, groupFullPath = TEAM_GROUP) =>
  Array.from({ length: times }, (_, i) => ({
    name,
    groupFullPath,
    createdAt: `${FIXTURE_YEAR}-${String(month).padStart(2, '0')}-${String((i % 27) + 1).padStart(2, '0')}T09:00:00Z`,
  }));

const privately = (times: number) =>
  Array.from({ length: times }, (_, i) => ({
    createdAt: `${FIXTURE_YEAR}-05-${String(i + 1).padStart(2, '0')}T09:00:00Z`,
  }));

const JOURNEY_AWARDS = [
  ...awarded('Level 3 Contributor', 9, 1, JOURNEY_GROUP),
  ...awarded('Notable Contributor', 6, 1, JOURNEY_GROUP),
  ...awarded('Hackathon Second Place', 5, 1, JOURNEY_GROUP),
  ...awarded('Fast review!', 3, 37),
  ...awarded('Bug squasher', 2, 4),
  ...awarded('Merge streak', 5, 7),
  ...awarded('Great mentor', 7, 12),
  ...awarded('Docs hero', 8),
];

const MANY_AWARDS = Array.from({ length: 30 }, (_, i) => awarded(`Award ${i + 1}`, (i % 12) + 1, (i % 7) + 1)).flat();

const guardianAwarded = (publicAwards: ReturnType<typeof awarded>, privateAwards = 0, instanceUrl = ON_GITLAB_COM) =>
  withAwards(FIXTURES.guardian, { publicAwards, privateAwards: privately(privateAwards) }, instanceUrl).figures;

export const ACHIEVEMENT_CASES = {
  journey: guardianAwarded(JOURNEY_AWARDS, 2),
  single: guardianAwarded(awarded('Docs hero', 8)),
  topTier: guardianAwarded([...awarded('Level 5 Contributor', 10, 1, JOURNEY_GROUP), ...awarded('Fast review!', 3, 6)]),
  selfManaged: guardianAwarded(JOURNEY_AWARDS, 0, SELF_MANAGED),
  many: guardianAwarded(MANY_AWARDS, 5),
  levelOnly: guardianAwarded(awarded('Level 2 Contributor', 4, 1, JOURNEY_GROUP)),
  firstLevel: guardianAwarded([
    ...awarded('Level 1 Contributor', 2, 1, JOURNEY_GROUP),
    ...awarded('Fast review!', 3, 6),
  ]),
  outranked: guardianAwarded([
    ...awarded('Level 5 Contributor', 10, 1, JOURNEY_GROUP),
    ...awarded('Hackathon Third Place', 5, 1, JOURNEY_GROUP),
  ]),
  podium: guardianAwarded([
    ...awarded('Hackathon First Place', 11, 1, JOURNEY_GROUP),
    ...awarded('Hackathon Second Place', 8, 1, JOURNEY_GROUP),
    ...awarded('Hackathon Third Place', 5, 1, JOURNEY_GROUP),
    ...awarded('Docs hero', 8),
  ]),
  carried: guardianAwarded([
    {
      name: 'Level 3 Contributor',
      groupFullPath: JOURNEY_GROUP,
      createdAt: `${Number(FIXTURE_YEAR) - 1}-06-12T09:00:00Z`,
    },
    ...awarded('Notable Contributor', 6, 1, JOURNEY_GROUP),
    ...awarded('Fast review!', 3, 6),
  ]),
  privateOnly: guardianAwarded([], 3),
} satisfies Record<string, StoryFigures>;

interface ContributedYear {
  merged?: number;
  reviewed?: string[];
  actions?: Partial<Record<ContributionAction, number>>;
  awards?: Sources['awards'];
}

const contributedSources = ({ merged = 0, reviewed = [], actions = {}, awards }: ContributedYear): Sources => {
  const contributions = Object.entries(actions).flatMap(([action, count]) =>
    repeated(count, action as ContributionAction),
  );
  return {
    authoredMergeRequests: {
      publicMergeRequests: Array.from({ length: merged }, (_, index) => ({
        ...publicProject('handbook'),
        ...NO_LINES,
        ...FEW_PIPELINES,
        createdAt: iso(noon(`${monthOf(index % 12)}-10`)),
        mergedAt: iso(noon(`${monthOf(index % 12)}-11`)),
      })),
      privateMergeRequests: [],
    },
    reviewedMergeRequests: {
      publicMergeRequests: reviewed.map((authorUsername, index) => ({
        createdAt: iso(noon(`${monthOf(index % 12)}-14`)),
        authorUsername,
        commentCounts: [],
      })),
      privateMergeRequests: [],
    },
    issues: { publicIssues: [], privateIssues: [] },
    epics: { publicEpics: [], privateEpics: [] },
    contributions: {
      publicContributions: contributions.map((action, index) => ({
        createdAt: iso(noon(`${FIXTURE_YEAR}-01-01`) + (index % 300) * DAY_MS),
        action,
        projectId: 'handbook',
        projectName: 'handbook',
        projectFullPath: 'gitlab-org/handbook',
      })),
      privateContributions: [],
    },
    ...(awards && { awards, instanceUrl: ON_GITLAB_COM }),
  };
};

const contributed = (subject: UserInfo, year: ContributedYear): StoryFixture =>
  fixture(subject, contributedSources(year));

export const ROUTE_CASES = {
  designer: contributed(subject('110', 'mara.lindqvist', 'Mara Lindqvist', '2021-03-08T09:00:00Z'), {
    merged: 2,
    actions: { design: 60, commented: 220, approved: 40, issueOpened: 15, mergeRequestOpened: 2, pushed: 3 },
  }),
  productManager: contributed(subject('111', 'joel.amari', 'Joel Amari', '2019-09-23T09:00:00Z'), {
    actions: { commented: 300, issueOpened: 110, issueClosed: 70, approved: 5 },
  }),
  commenter: contributed(subject('121', 'hugo.lambert', 'Hugo Lambert', '2016-10-03T09:00:00Z'), {
    reviewed: Array.from({ length: 60 }, (_, index) => ['ana.costa', 'ben.okoye', 'chen.wei'][index % 3] as string),
    actions: { commented: 700, approved: 60 },
  }),
  reviewer: contributed(subject('112', 'kofi.brandt', 'Kofi Brandt', '2015-02-16T09:00:00Z'), {
    merged: 10,
    actions: { mergeRequestOpened: 12, pushed: 40, approved: 160, mergeRequestMerged: 60, commented: 500 },
  }),
  halfAndHalf: contributed(subject('113', 'ravi.lund', 'Ravi Lund', '2020-06-01T09:00:00Z'), {
    merged: 20,
    actions: { mergeRequestOpened: 24, pushed: 76, commented: 100 },
  }),
  community: contributed(subject('114', 'eva.moretti', 'Eva Moretti', '2025-04-14T09:00:00Z'), {
    merged: 3,
    actions: { mergeRequestOpened: 4, pushed: 9, mergeRequestClosed: 1, commented: 14, issueOpened: 2 },
  }),
  newcomer: contributed(subject('120', 'sofia.brandao', 'Sofia Brandão', '2026-02-02T09:00:00Z'), {
    merged: 1,
    actions: { mergeRequestOpened: 1, pushed: 4, commented: 40, issueOpened: 1 },
  }),
  oneComment: contributed(subject('117', 'ida.varga', 'Ida Varga', '2023-05-22T09:00:00Z'), {
    actions: { commented: 1 },
  }),
  prolific: contributed(subject('122', 'aiko.tanaka', 'Aiko Tanaka', '2014-09-01T09:00:00Z'), {
    actions: { commented: 4800, approved: 1200, issueOpened: 200 },
  }),
  private: contributed(subject('115', 'noor.haddad', 'Noor Haddad', '2024-11-04T09:00:00Z'), {}),
  privateAwarded: contributed(subject('116', 'tomas.ek', 'Tomas Ek', '2018-01-15T09:00:00Z'), {
    awards: { publicAwards: awarded('Docs hero', 8), privateAwards: [] },
  }),
} satisfies Record<string, StoryFixture>;

type ProjectWork = Record<string, Partial<Record<ContributionAction, number>>>;

interface CollaboratedYear {
  projects: ProjectWork;
  byMonth: number[];
  people: string[];
  issueTitles: string[];
  awards?: Sources['awards'];
}

const spreadOut = <T>(groups: T[][]): T[] =>
  groups
    .flatMap((group) => group.map((item, index) => ({ item, at: (index + 0.5) / group.length })))
    .sort((a, b) => a.at - b.at)
    .map(({ item }) => item);

const collaboratedSources = ({ projects, byMonth: weights, people, issueTitles, awards }: CollaboratedYear) => {
  const work = spreadOut(
    Object.entries(projects).flatMap(([project, actions]) =>
      Object.entries(actions).map(([action, count]) =>
        repeated(count, { project, action: action as ContributionAction }),
      ),
    ),
  );
  const all = weights.reduce((sum, weight) => sum + weight, 0);
  const upTo = weights.map((_, month) => weights.slice(0, month + 1).reduce((sum, weight) => sum + weight, 0) / all);
  const contributions = work.map(({ project, action }, index) => {
    const month = upTo.findIndex((share) => share > (index + 0.5) / work.length);
    const day = String(1 + ((index * 3) % 20)).padStart(2, '0');
    const hour = String(9 + (index % 9)).padStart(2, '0');
    return {
      createdAt: `${monthOf(month)}-${day}T${hour}:00:00Z`,
      action,
      projectId: project,
      projectName: project,
      projectFullPath: `gitlab-org/${project}`,
    };
  });
  const person = (index: number) => people[index % people.length] as string;
  const ofAction = (wanted: ContributionAction) => contributions.filter(({ action }) => action === wanted);
  return {
    authoredMergeRequests: {
      publicMergeRequests: ofAction('mergeRequestOpened').map(({ createdAt, projectId }, index) => ({
        ...publicProject(projectId),
        ...NO_LINES,
        ...FEW_PIPELINES,
        createdAt,
        mergedAt: null,
        reviewerUsernames: [person(index)],
      })),
      privateMergeRequests: [],
    },
    reviewedMergeRequests: {
      publicMergeRequests: ofAction('approved').map(({ createdAt }, index) => ({
        createdAt: iso(Date.parse(createdAt) - DAY_MS),
        authorUsername: person(index),
        commentCounts: [],
      })),
      privateMergeRequests: [],
    },
    issues: {
      publicIssues: ofAction('issueOpened').map(({ createdAt, projectId }, index) => {
        const commentCounts = [0, 1, 2].map((step) => ({
          author: person(index * 3 + step),
          numberOfComments: 1 + ((index + step) % 4),
        }));
        return {
          createdAt,
          closedAt: null,
          state: 'opened',
          title: issueTitles[index % issueTitles.length] as string,
          webUrl: `${FIXTURE_INSTANCE}/gitlab-org/${projectId}/-/issues/${index + 1}`,
          commentCount: commentCounts.reduce((sum, { numberOfComments }) => sum + numberOfComments, 0),
          commentCounts,
        };
      }),
      privateIssues: [],
    },
    epics: { publicEpics: [], privateEpics: [] },
    contributions: { publicContributions: contributions, privateContributions: [] },
    ...(awards && { awards, instanceUrl: ON_GITLAB_COM }),
  } satisfies Sources;
};

const DESIGN_GUILD = 'design-guild/awards';

const DESIGNER_YEAR: CollaboratedYear = {
  projects: {
    'lantern-ui': { commented: 150, approved: 34, issueOpened: 9, design: 22, mergeRequestOpened: 1, issueClosed: 4 },
    'harbor-docs': { commented: 170, approved: 10, issueOpened: 3, design: 8, issueClosed: 1 },
    orchard: { commented: 70, approved: 14, issueOpened: 4, design: 6, issueClosed: 1 },
    'tidewater-api': { commented: 45, approved: 9, issueOpened: 3, design: 4, issueClosed: 1 },
    'meadow-cli': { commented: 30, approved: 6, issueOpened: 3 },
    quarry: { commented: 18, approved: 4, issueOpened: 2, issueClosed: 1 },
    kiln: { commented: 10, approved: 2, issueOpened: 1 },
    'signal-garden': { commented: 7, approved: 1 },
  },
  byMonth: [30, 38, 52, 44, 41, 36, 22, 28, 61, 55, 47, 46],
  people: [
    'tomas.ferreira',
    'ada.mwangi',
    'jun.park',
    'elif.demir',
    'oskar.berg',
    'priyanka.nair',
    'lucas.moreau',
    'zara.ahmed',
    'kofi.mensah',
    'ines.vidal',
    'mateo.ruiz',
  ],
  issueTitles: [
    'Empty states for the pipeline editor',
    'Spacing tokens drift between docs and components',
    'Audit focus rings on dark backgrounds',
    'Illustrations for the onboarding checklist',
    'Settings page: group related toggles',
  ],
  awards: {
    publicAwards: [...awarded('Great mentor', 4, 2, DESIGN_GUILD), ...awarded('Docs hero', 6, 1, DESIGN_GUILD)],
    privateAwards: [],
  },
};

const withoutDesigns = (projects: ProjectWork): ProjectWork =>
  Object.fromEntries(Object.entries(projects).map(([project, { design: _, ...actions }]) => [project, actions]));

const collaborated = (subject: UserInfo, year: CollaboratedYear): StoryFixture =>
  fixture(subject, collaboratedSources(year));

export const COLLABORATION_CASES = {
  designer: collaborated(subject('118', 'mira.castellanos', 'Mira Castellanos', '2020-03-09T09:00:00Z'), DESIGNER_YEAR),
  approver: collaborated(subject('119', 'linnea.sund', 'Linnea Sund', '2017-05-02T09:00:00Z'), {
    ...DESIGNER_YEAR,
    projects: withoutDesigns(DESIGNER_YEAR.projects),
  }),
} satisfies Record<string, StoryFixture>;

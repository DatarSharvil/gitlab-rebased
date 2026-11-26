import type { PublishedData } from '~/cli/published_files';
import { GITLAB_COM } from '~/shared/gitlabCom';

type Awards = NonNullable<PublishedData['awards']>;

export const ACHIEVEMENT_YEAR = '2026';

export const ON_GITLAB_COM = GITLAB_COM;

export const SELF_MANAGED = 'https://gitlab.example.com';

const JOURNEY = 'gitlab-org/achievements';

const imageOf = (name: string, colour: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' rx='12' fill='${colour}'/><text x='32' y='40' font-size='22' text-anchor='middle' fill='white'>${name.slice(0, 2)}</text></svg>`,
  )}`;

const DESCRIPTIONS: Record<string, string> = {
  'Notable Contributor': 'Named the notable contributor of a GitLab release',
  'Hackathon Second Place': 'Placed second in a GitLab Hackathon',
  'Fast review!': 'Reviewed a merge request within an hour of being asked',
};

const award = (name: string, createdAt: string, groupFullPath = JOURNEY, colour = '#7759c2') => ({
  createdAt,
  showOnProfile: true as const,
  name,
  description: DESCRIPTIONS[name] ?? null,
  avatarUrl: imageOf(name, colour),
  groupFullPath,
});

const privately = (createdAt: string) => ({ createdAt });

export const AWARDS = {
  contributor: {
    publicAwards: [
      award('Level 3 Contributor', '2025-11-04T10:00:00Z'),
      award('Notable Contributor', '2026-03-19T16:00:00Z', JOURNEY, '#e9be74'),
      award('Hackathon Second Place', '2026-05-28T12:00:00Z', JOURNEY, '#5c9e7a'),
      award('Notable Contributor', '2026-08-20T16:00:00Z', JOURNEY, '#e9be74'),
      award('Fast review!', '2026-02-10T09:30:00Z', 'acme/recognition', '#428fdc'),
      award('Fast review!', '2026-06-02T14:15:00Z', 'acme/recognition', '#428fdc'),
      award('Fast review!', '2026-10-21T08:45:00Z', 'acme/recognition', '#428fdc'),
      award('100 Reviews!', '2025-07-01T09:00:00Z', 'acme/recognition', '#428fdc'),
    ],
    privateAwards: [
      privately('2026-04-01T09:00:00Z'),
      privately('2026-09-14T09:00:00Z'),
      privately('2025-12-02T09:00:00Z'),
    ],
  },
  hackathons: {
    publicAwards: [
      award('Hackathon Third Place', '2026-02-12T12:00:00Z'),
      award('Hackathon First Place', '2026-09-24T12:00:00Z'),
      award('Hackathon Second Place', '2026-05-28T12:00:00Z'),
      award('Notable Contributor', '2025-10-16T16:00:00Z'),
    ],
    privateAwards: [],
  },
  journeyLastYear: {
    publicAwards: [
      award('Notable Contributor', '2025-03-19T16:00:00Z'),
      award('Hackathon First Place', '2025-05-28T12:00:00Z'),
      award('Level 2 Contributor', '2025-06-30T10:00:00Z'),
    ],
    privateAwards: [],
  },
  levelledUp: {
    publicAwards: [
      award('Level 2 Contributor', '2025-04-11T10:00:00Z'),
      award('Level 3 Contributor', '2026-06-30T10:00:00Z'),
    ],
    privateAwards: [],
  },
  topContributorLevel: {
    publicAwards: [
      award('Level 4 Contributor', '2025-02-11T10:00:00Z'),
      award('Level 5 Contributor', '2026-08-04T10:00:00Z'),
    ],
    privateAwards: [],
  },
  levelledUpAfterTheYear: {
    publicAwards: [
      award('Level 3 Contributor', '2025-04-11T10:00:00Z'),
      award('Level 4 Contributor', '2027-01-08T10:00:00Z'),
    ],
    privateAwards: [],
  },
  lowerContributorLevelAfterAHigher: {
    publicAwards: [
      award('Level 4 Contributor', '2026-03-12T10:00:00Z'),
      award('Level 2 Contributor', '2026-09-01T10:00:00Z'),
    ],
    privateAwards: [],
  },
  lookalikeContributorLevel: {
    publicAwards: [award('Level 4 Contributor', '2026-02-03T10:00:00Z', 'acme/achievements')],
    privateAwards: [],
  },
  onlyPrivate: {
    publicAwards: [],
    privateAwards: [privately('2026-01-20T09:00:00Z'), privately('2026-07-07T09:00:00Z')],
  },
  none: { publicAwards: [], privateAwards: [] },
} satisfies Record<string, Awards>;

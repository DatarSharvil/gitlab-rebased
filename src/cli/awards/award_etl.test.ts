import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY } from '~/shared/capabilities';
import type { ETLConfig } from '../config';
import { askedFor } from '../testing/asked_for';
import { liveDependencies } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { WORLD, type WorldAward, type WorldGroup } from '../testing/world';
import { AwardETLProcessor } from './award_etl';

const awardFrom = (group: WorldGroup | null, overrides: Partial<WorldAward> = {}): WorldAward => ({
  createdAt: `${WORLD.year}-06-24T09:00:00Z`,
  showOnProfile: true,
  achievement: {
    name: 'Merger',
    description: 'Merged a merge request',
    avatarUrl: `${WORLD.instanceUrl}/uploads/-/system/achievements/achievement/avatar/1/merger.png`,
    group,
  },
  ...overrides,
});

const gathered = (awards: WorldAward[], overrides: Partial<ETLConfig> = {}) =>
  new AwardETLProcessor(liveDependencies(gitlabDouble({}, { ...WORLD, awards }), overrides)).process();

describe('an award from a public group the reader shows on their profile', () => {
  it('is published with its date and its achievement’s name, description, image and awarding group', async () => {
    const { publicAwards, privateAwards } = await gathered([awardFrom(WORLD.openGroup)]);

    expect(publicAwards).toEqual([
      {
        createdAt: `${WORLD.year}-06-24T09:00:00Z`,
        showOnProfile: true,
        name: 'Merger',
        description: 'Merged a merge request',
        avatarUrl: 'https://gitlab.example.com/uploads/-/system/achievements/achievement/avatar/1/merger.png',
        groupFullPath: 'open-group',
      },
    ]);
    expect(privateAwards).toEqual([]);
  });
});

describe('an award the run may not publish', () => {
  it.each([
    ['from a private group', WORLD.closedGroup],
    ['from a group the reader may not read', null],
    ['from a public group that fails the group check', WORLD.lockedGroup],
  ])('is kept as its date alone, %s', async (_case, group) => {
    const { publicAwards, privateAwards } = await gathered([awardFrom(group)]);

    expect(publicAwards).toEqual([]);
    expect(privateAwards).toEqual([{ createdAt: `${WORLD.year}-06-24T09:00:00Z` }]);
  });
});

describe('the awards a run gathers', () => {
  it('leaves out an award the reader hides on their profile, from either bucket', async () => {
    const { publicAwards, privateAwards } = await gathered([awardFrom(WORLD.openGroup, { showOnProfile: false })]);

    expect([...publicAwards, ...privateAwards]).toEqual([]);
  });

  it('publishes an achievement awarded three times as three awards', async () => {
    const { publicAwards } = await gathered(
      ['03', '06', '09'].map((month) =>
        awardFrom(WORLD.openGroup, { createdAt: `${WORLD.year}-${month}-01T09:00:00Z` }),
      ),
    );

    expect(publicAwards.map(({ name, createdAt }) => [name, createdAt])).toEqual([
      ['Merger', `${WORLD.year}-03-01T09:00:00Z`],
      ['Merger', `${WORLD.year}-06-01T09:00:00Z`],
      ['Merger', `${WORLD.year}-09-01T09:00:00Z`],
    ]);
  });

  it('publishes no image the instance does not serve', async () => {
    const elsewhere = awardFrom(WORLD.openGroup);
    const { publicAwards } = await gathered([
      { ...elsewhere, achievement: { ...elsewhere.achievement, avatarUrl: 'https://images.example.org/merger.png' } },
    ]);

    expect(publicAwards[0]?.avatarUrl).toBeNull();
  });

  it('writes no private award for a public-only run', async () => {
    const { publicAwards, privateAwards } = await gathered(
      [awardFrom(WORLD.openGroup), awardFrom(WORLD.closedGroup), awardFrom(null)],
      { publicOnly: true },
    );

    expect(publicAwards).toHaveLength(1);
    expect(privateAwards).toEqual([]);
  });
});

// GitLab before 17.3 rejects `showOnProfile`, and before 19.6 may answer an empty list for awards it holds.
describe('a run that cannot trust the reader’s awards', () => {
  it('asks GitLab nothing and publishes none', async () => {
    const { transport, documents } = askedFor(gitlabDouble({}, { ...WORLD, awards: [awardFrom(WORLD.openGroup)] }));
    const dependencies = liveDependencies(transport);
    dependencies.gathered.add('probed_capabilities', { ...EVERY_CAPABILITY, achievements: false });

    const { publicAwards, privateAwards } = await new AwardETLProcessor(dependencies).process();

    expect([...publicAwards, ...privateAwards]).toEqual([]);
    expect(documents).toEqual([]);
  });
});

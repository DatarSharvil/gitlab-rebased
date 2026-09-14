import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { askedFor } from '../testing/asked_for';
import { collectStrings } from '../testing/collect_strings';
import { onePage, PAGE_SIZE } from '../testing/connections';
import { type ETLDependencies, liveDependencies, permissiveDependencies, testConfig } from '../testing/etl_harness';
import { gitlabDouble } from '../testing/gitlab_double';
import { openProjects, WORLD } from '../testing/world';
import { UserDetailsETLProcessor, userDetailsOutputSchema } from './user_details_etl';
import type { StarredProject, UserDetailsResponse } from './user_details_fetch';

type UserNode = UserDetailsResponse['users']['nodes'][number];

class TestableUserDetailsETLProcessor extends UserDetailsETLProcessor {
  runTransform(nodes: UserNode[]) {
    return this.transform({
      usernames: new Set(nodes.map((node) => node.username)),
      collaborators: nodes.map((node) => ({ ...node, starred: node.starredProjects.nodes })),
    });
  }

  runExtract() {
    return this.extract();
  }

  async runExtractAndTransform() {
    return this.transform(await this.extract());
  }
}

const aUser = (overrides: Partial<UserNode> = {}): UserNode => ({
  username: 'collaborator',
  bio: null,
  avatarUrl: '/uploads/-/system/user/avatar/2731/avatar.png',
  createdAt: '2020-06-02T11:04:00Z',
  starredProjects: onePage([]),
  groupCount: 3,
  jobTitle: null,
  organization: null,
  ...overrides,
});

const aStarredProject = (overrides: Partial<StarredProject> = {}): StarredProject => ({
  id: 'gid://gitlab/Project/1',
  name: 'Open Project',
  fullPath: 'open-group/open-project',
  visibility: 'public',
  group: { id: 'gid://gitlab/Group/1', fullPath: 'open-group', visibility: 'public' },
  ...overrides,
});

/** The reader's own profile, which is the list every other list in this file is taken against. */
const theReader = (starred: StarredProject[]): UserNode =>
  aUser({ username: testConfig().username, starredProjects: onePage(starred) });

const processorFor = (nodes: UserNode[], dependencies: ETLDependencies = permissiveDependencies()) => {
  const processor = new TestableUserDetailsETLProcessor(dependencies);
  return processor.runTransform(nodes);
};

/** The starred projects the transform published, by the username it published them under. */
const publishedStars = async (nodes: UserNode[], dependencies?: ETLDependencies) => {
  const { users } = await processorFor(nodes, dependencies);
  return new Map(users.map((user) => [user.username, user.starredProjects]));
};

/**
 * Those of one collaborator who stars exactly the given projects, with the reader starring them
 * too. Only what the two of them share is settled at all, so a case about the verdict has to be a
 * case the reader shares — the ones they do not are their own suite.
 */
const starredProjectsOf = async (nodes: StarredProject[], dependencies?: ETLDependencies) =>
  (await publishedStars([theReader(nodes), aUser({ starredProjects: onePage(nodes) })], dependencies)).get('collaborator'); // prettier-ignore

describe('UserDetailsETLProcessor', () => {
  it('resolves an avatar the instance serves against the instance', async () => {
    const { users } = await processorFor([aUser()]);

    expect(users[0]?.avatarUrl).toBe('https://gitlab.example.com/uploads/-/system/user/avatar/2731/avatar.png');
  });

  it.each([
    ['gravatar', 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a?s=80&d=identicon'],
    ['libravatar', 'https://seccdn.libravatar.org/avatar/352640c402f5221fc7f0e4372926a324a75971c2?s=80&d=identicon'],
    ['a host holding the address in the clear', 'https://avatars.example.net/?email=someone%40example.com'],
  ])('publishes no trace of an avatar derived from an address — %s', async (_name, avatarUrl) => {
    const { users } = await processorFor([aUser({ avatarUrl })]);

    expect(users[0]?.avatarUrl).toBeNull();
    expect(collectStrings(users).join('\n')).not.toContain('2b2045861e8f3755438f420bda935dd0e35e77d2a');
    expect(collectStrings(users).join('\n')).not.toContain('352640c402f5221fc7f0e4372926a324a75971c2');
    expect(collectStrings(users).join('\n')).not.toContain('someone%40example.com');
  });

  it('keeps every other profile field a person entered themselves', async () => {
    const { users } = await processorFor([
      aUser({
        avatarUrl: 'https://secure.gravatar.com/avatar/2b2045861e8f3755438f420bda935dd0e35e77d2a',
        bio: 'Ordinary bio',
        jobTitle: 'Ordinary job title',
        organization: 'Ordinary organization',
      }),
    ]);

    expect(users[0]).toMatchObject({
      username: 'collaborator',
      bio: 'Ordinary bio',
      jobTitle: 'Ordinary job title',
      organization: 'Ordinary organization',
      createdAt: '2020-06-02T11:04:00Z',
      groupCount: 3,
    });
  });

  it('survives an instance that serves no avatar at all, which two public instances do', async () => {
    const { users } = await processorFor([aUser({ avatarUrl: null })]);

    expect(users[0]?.avatarUrl).toBeNull();
    expect(userDetailsOutputSchema.safeParse({ users }).success).toBe(true);
  });
});

// A collaborator's stars are somebody else's reading list, so each one is a record whose visibility
// the run has to settle before naming it. There is no private bucket for a star: one the run
// cannot publish is dropped, and the profile says nothing about it.
describe('a collaborator’s starred projects', () => {
  it('publishes the name and path of one whose project and group are both public', async () => {
    expect(await starredProjectsOf([aStarredProject()])).toEqual([
      { name: 'Open Project', fullPath: 'open-group/open-project' },
    ]);
  });

  it('publishes one in no group at all, which a personal namespace project is', async () => {
    expect(await starredProjectsOf([aStarredProject({ fullPath: 'someone/toy', group: null })])).toEqual([
      { name: 'Open Project', fullPath: 'someone/toy' },
    ]);
  });

  it('addresses its project and its group the way a project names them', async () => {
    const dependencies = permissiveDependencies();
    const askedTheProject = vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings');
    const askedTheGroup = vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible');

    await starredProjectsOf([aStarredProject()], dependencies);

    expect(askedTheProject).toHaveBeenCalledWith('open-group/open-project', 'fullPath');
    expect(askedTheGroup).toHaveBeenCalledWith('open-group', 'fullPath');
  });

  // The verdict comes first and the raw facts narrow it, which is what every other record does.
  // A star settled here on a raw fact instead would be a second statement of the check order.
  it('asks for a verdict on a star its own raw facts already redact', async () => {
    const dependencies = permissiveDependencies();
    const askedTheProject = vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings');

    await starredProjectsOf([aStarredProject({ visibility: 'private' })], dependencies);

    expect(askedTheProject).toHaveBeenCalledWith('open-group/open-project', 'fullPath');
  });

  it('drops one whose project the run cannot prove public', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: false,
      issuesPublic: false,
      mrsPublic: false,
    });

    expect(await starredProjectsOf([aStarredProject()], dependencies)).toEqual([]);
  });

  it('drops one whose group the run cannot prove visible', async () => {
    const dependencies = permissiveDependencies();
    vi.spyOn(dependencies.groupInfoClient, 'isGroupVisible').mockResolvedValue({
      isVisible: false,
      reason: 'Group restricts access by IP range',
    });

    expect(await starredProjectsOf([aStarredProject()], dependencies)).toEqual([]);
  });

  // The verdict already fails closed on both; these narrow it to the raw facts, as every other
  // record does, so a classifier that answered wrongly withholds the star rather than naming it.
  it.each([
    ['the project is not public', { visibility: 'private' }],
    ['its group is not public', { group: { id: 'gid://gitlab/Group/1', fullPath: 'closed-group', visibility: 'private' } }], // prettier-ignore
  ])('drops one the raw facts say %s', async (_case, overrides) => {
    expect(await starredProjectsOf([aStarredProject(overrides)])).toEqual([]);
  });

  const cleaning: string[] = [];

  afterEach(async () => {
    await Promise.all(cleaning.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  });

  /** How many projects the one collaborator stars, and how many of those the reader stars too. */
  interface Stars {
    readonly starred: number;
    readonly shared: number;
  }

  /** The world at those volumes, with a project apiece for the collaborator to star. */
  const starring = ({ starred: count, shared }: Stars) => {
    const starred = openProjects(count, 'starred');

    return { ...WORLD, projects: [...WORLD.projects, ...starred], collaborators: [{ username: 'ada-okoro', starred }], starred: starred.slice(0, shared) }; // prettier-ignore
  };

  /** Every project lookup the run made: the two GraphQL forms, and the REST route each one costs. */
  const lookups = ({ documents, urls }: { documents: readonly string[]; urls: readonly string[] }) => ({
    byId: documents.filter((document) => document.includes('query projectDetailsGid(')).length,
    byPath: documents.filter((document) => document.includes('query projectDetails(')).length,
    routes: urls.filter((url) => url.includes('/api/v4/projects/')).length,
  });

  /**
   * The processor over that world, reading the one published file it needs off a real directory:
   * `extract` seeds its usernames from what the run has already written, so there is no way in
   * that does not go through the disk.
   */
  const processorOver = async (stars: Stars) => {
    const outputPath = await mkdtemp(join(tmpdir(), 'rebased-stars-'));
    cleaning.push(outputPath);

    const mergeRequests = {
      publicMergeRequests: [
        { authorUsername: 'ada-okoro', reviewerUsernames: [], commitCounts: [], commentCounts: [] },
      ],
    };
    await Promise.all([
      writeFile(join(outputPath, 'reviewed_merge_requests.json'), JSON.stringify(mergeRequests)),
      writeFile(join(outputPath, 'authored_merge_requests.json'), JSON.stringify({ publicMergeRequests: [] })),
      writeFile(join(outputPath, 'issues.json'), JSON.stringify({ publicIssues: [] })),
      writeFile(join(outputPath, 'epics.json'), JSON.stringify({ publicEpics: [] })),
    ]);

    const requests = askedFor(gitlabDouble({}, starring(stars)));
    const dependencies = liveDependencies(requests.transport, {
      outputPath,
      instanceUrl: WORLD.instanceUrl,
      username: WORLD.username,
    });

    return {
      processor: new TestableUserDetailsETLProcessor(dependencies),
      asked: vi.spyOn(dependencies.client, 'fetchGql'),
      requests,
    };
  };

  /**
   * The names come off the published files, which say who the reader worked with rather than who
   * the reader is. Every list in this file is now taken against the reader's own, so a run that
   * asked only for the names it found there would settle every collaborator's stars against
   * nothing and publish an empty panel.
   */
  it('asks for the reader’s own profile, which no record it reads need name', async () => {
    const { processor } = await processorOver({ starred: 1, shared: 1 });

    const { usernames } = await processor.runExtract();

    expect([...usernames]).toContain(WORLD.username);
  });

  /**
   * The connection this change is mostly about. A profile query answers for ten collaborators at
   * once, so it carries ten star connections and one cursor, and the run cannot walk any of them
   * from there — the first page rides along, and a collaborator who overflowed it is walked on its
   * own afterwards. Somebody starring more than a hundred projects is ordinary; before this, every
   * star past the hundredth was missing from the report with nothing said.
   */
  describe('one who stars more than a page holds', () => {
    const STARS = PAGE_SIZE + 50;

    const extractOver = async (count: number) => {
      const { processor, asked } = await processorOver({ starred: count, shared: 0 });
      return { collaborators: (await processor.runExtract()).collaborators, asked };
    };

    it('walks on for the pages the profile query could not carry', async () => {
      const { collaborators } = await extractOver(STARS);

      expect(collaborators[0].starred).toHaveLength(STARS);
    });

    it('spends one request on the profiles and one on each page past the first', async () => {
      const { asked } = await extractOver(STARS);

      expect(asked).toHaveBeenCalledTimes(2);
    });

    // Which is the trade: the walk exists for the account that needs it and is never paid for by
    // the account that does not.
    it('spends nothing more where the first page was the whole of it', async () => {
      const { collaborators, asked } = await extractOver(PAGE_SIZE);

      expect(collaborators[0].starred).toHaveLength(PAGE_SIZE);
      expect(asked).toHaveBeenCalledTimes(1);
    });
  });

  /**
   * Every star costs a verdict and every verdict costs a project lookup, which is what makes this
   * the most expensive thing the run does. It is also the one processor holding every record it
   * will classify before it classifies any of them — so the half of that lookup which takes a list
   * of ids goes out as a list, and the half that is a route per project does not.
   */
  describe('the project lookups its stars cost', () => {
    const STARS = 25;

    it('asks for the projects by the batch rather than one at a time', async () => {
      const { processor, requests } = await processorOver({ starred: STARS, shared: STARS });

      await processor.runExtractAndTransform();

      expect(lookups(requests)).toEqual({ byId: 3, byPath: 0, routes: STARS });
    });

    it('publishes the same stars as it would have one at a time', async () => {
      const { processor } = await processorOver({ starred: STARS, shared: STARS });

      const { users } = await processor.runExtractAndTransform();

      expect(users[0].starredProjects).toHaveLength(STARS);
    });
  });

  // The panel these lists feed draws the overlap and nothing else, so a star the reader has not
  // starred too can never reach a cell — and settling it is what this processor mostly spends.
  describe('one the reader has not starred too', () => {
    const shared = aStarredProject({ id: 'gid://gitlab/Project/1', name: 'Shared', fullPath: 'open-group/shared' });
    const theirs = aStarredProject({ id: 'gid://gitlab/Project/2', name: 'Theirs', fullPath: 'open-group/theirs' });
    const mine = aStarredProject({ id: 'gid://gitlab/Project/3', name: 'Mine', fullPath: 'open-group/mine' });

    it('is not published, where the one they both starred is', async () => {
      const published = await publishedStars([theReader([shared, mine]), aUser({ starredProjects: onePage([shared, theirs]) })]); // prettier-ignore

      expect(published.get('collaborator')).toEqual([{ name: 'Shared', fullPath: 'open-group/shared' }]);
    });

    // The reader's own list is not an overlap with anybody: it is the panel's columns, and the one
    // reading list on this page that belongs to the person the page is for.
    it('leaves the reader’s own stars whole', async () => {
      const published = await publishedStars([
        theReader([shared, mine]),
        aUser({ starredProjects: onePage([shared]) }),
      ]);

      expect(published.get(testConfig().username)).toEqual([
        { name: 'Shared', fullPath: 'open-group/shared' },
        { name: 'Mine', fullPath: 'open-group/mine' },
      ]);
    });

    it('names nothing of it, no more than of a star it dropped', async () => {
      const { users } = await processorFor([theReader([]), aUser({ starredProjects: onePage([theirs]) })]);

      expect(collectStrings(users).join('\n')).not.toContain('Theirs');
      expect(collectStrings(users).join('\n')).not.toContain('open-group/theirs');
    });

    // The reader's profile is asked for by name, so its absence is the instance refusing to answer
    // for them. Every list in the file empties at once when it does, and an empty panel is what a
    // reader who has starred nothing gets too — so the run says which of the two this was.
    it('is every star there is, where no profile came back for the reader at all', async () => {
      const dependencies = permissiveDependencies();
      const warned = vi.spyOn(dependencies.logger, 'warning');

      const { users } = await processorFor([aUser({ starredProjects: onePage([shared]) })], dependencies);

      expect(users[0].starredProjects).toEqual([]);
      expect(warned).toHaveBeenCalled();
    });

    it('costs no lookup, where the five they both starred cost five', async () => {
      const { processor, requests } = await processorOver({ starred: 25, shared: 5 });

      await processor.runExtractAndTransform();

      expect(lookups(requests)).toEqual({ byId: 1, byPath: 0, routes: 5 });
    });

    // The reader who has starred nothing gets an empty grid whatever this run spends, and before
    // this change it spent a lookup on all 25 to draw it.
    it('costs nothing at all for a reader who has starred nothing', async () => {
      const { processor, requests } = await processorOver({ starred: 25, shared: 0 });

      await processor.runExtractAndTransform();

      expect(lookups(requests)).toEqual({ byId: 0, byPath: 0, routes: 0 });
    });
  });

  it('names nothing of a star it dropped', async () => {
    const dropped = [aStarredProject({ name: 'Acquisition Q4', fullPath: 'closed-group/acquisition', visibility: 'private' })]; // prettier-ignore
    const { users } = await processorFor([theReader(dropped), aUser({ starredProjects: onePage(dropped) })]);

    expect(collectStrings(users).join('\n')).not.toContain('Acquisition Q4');
    expect(collectStrings(users).join('\n')).not.toContain('closed-group/acquisition');
  });
});

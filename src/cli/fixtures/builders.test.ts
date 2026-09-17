import { describe, expect, it } from 'vitest';
import { EVERY_CAPABILITY, NO_CAPABILITY, type RunCapabilities } from '~/shared/capabilities';
import { buildFixtures } from './builders';
import { buildWorld } from './world';

const aFixtureBundle = (capabilities: RunCapabilities = EVERY_CAPABILITY) =>
  buildFixtures(
    buildWorld({
      year: 2026,
      username: 'rebased-demo',
      instanceUrl: 'https://gitlab.com',
      capabilities,
      seed: 20261201,
    }),
  );

describe('buildFixtures', () => {
  it('generates collaborators both with and without an avatar', () => {
    const { users } = aFixtureBundle().user_details;

    expect(users.filter((user) => user.avatarUrl === null).length).toBeGreaterThan(0);
    expect(users.filter((user) => user.avatarUrl !== null).length).toBeGreaterThan(0);
  });

  it('generates only avatars the instance serves, because a run writes nothing else to disk', () => {
    const { users } = aFixtureBundle().user_details;

    for (const user of users) {
      if (user.avatarUrl !== null) {
        expect(new URL(user.avatarUrl).origin).toBe('https://gitlab.com');
      }
    }
  });

  it('generates the data a capable instance answers for, so the absent case is a real difference', () => {
    const { epics, issues, network_graph } = aFixtureBundle();

    expect(epics.publicEpics.length + epics.privateEpics.length).toBeGreaterThan(0);
    expect(network_graph.epics.length).toBeGreaterThan(0);
    expect(issues.publicIssues.filter((issue) => issue.weight !== null).length).toBeGreaterThan(0);
    expect(issues.publicIssues.filter((issue) => issue.hasBlockingIssues).length).toBeGreaterThan(0);
    expect(issues.publicIssues.filter((issue) => issue.hasEpic).length).toBeGreaterThan(0);
  });

  it('generates files both with and without an extension, because the charts bucket them differently', () => {
    const { authored_merge_requests } = aFixtureBundle();
    const extensions = authored_merge_requests.publicMergeRequests.flatMap((mr) =>
      mr.fileTypeCounts.map((fileType) => fileType.extension),
    );

    expect(extensions.filter((extension) => extension === '').length).toBeGreaterThan(0);
    expect(extensions.filter((extension) => extension !== '').length).toBeGreaterThan(0);
  });

  // `src/web/overview/languageTally.test.ts` asserts these agree over this corpus; that holds only while it has them.
  it('generates a shouted extension and a dot inside a directory name', () => {
    const { authored_merge_requests } = aFixtureBundle();
    const paths = authored_merge_requests.publicMergeRequests.flatMap((mr) =>
      mr.diffStats.map((diffStat) => diffStat.path),
    );
    const basename = (path: string) => path.slice(path.lastIndexOf('/') + 1);

    expect(paths.filter((path) => basename(path) !== basename(path).toLowerCase()).length).toBeGreaterThan(0);
    expect(paths.filter((path) => !basename(path).includes('.') && path.includes('.')).length).toBeGreaterThan(0);
  });

  // A bundle whose record says the instance has no epics, carrying epics, renders the notice over real data.
  it('withholds every gated field from a bundle whose record says the instance cannot answer', () => {
    const { run_capabilities, epics, issues, network_graph } = aFixtureBundle(NO_CAPABILITY);

    expect(run_capabilities).toEqual(NO_CAPABILITY);
    expect(epics).toEqual({ publicEpics: [], privateEpics: [] });
    expect(network_graph.epics).toEqual([]);

    const allIssues = [...issues.publicIssues, ...issues.privateIssues];
    expect(allIssues.length).toBeGreaterThan(0);
    expect(allIssues.every((issue) => issue.weight === null)).toBe(true);
    expect(allIssues.every((issue) => !issue.hasBlockingIssues)).toBe(true);
    expect(allIssues.every((issue) => !issue.hasEpic)).toBe(true);
    expect(network_graph.issues.every((issue) => issue.epicId === undefined)).toBe(true);
  });

  it('withholds one capability without touching the others', () => {
    const { run_capabilities, epics, issues } = aFixtureBundle({ ...EVERY_CAPABILITY, issueWeight: false });

    expect(run_capabilities.issueWeight).toBe(false);
    expect(epics.publicEpics.length).toBeGreaterThan(0);
    expect(issues.publicIssues.every((issue) => issue.weight === null)).toBe(true);
    expect(issues.publicIssues.filter((issue) => issue.hasBlockingIssues).length).toBeGreaterThan(0);
  });
});
// Built here rather than read from tmp/published/, which unit-tests runs too early to have (#76).
const graphIssues = aFixtureBundle().network_graph.issues;

describe('generated network graph issues', () => {
  it('gives no private issue a linkedIssueIds key at all', () => {
    const privateIssues = graphIssues.filter((issue) => issue.isPrivate);

    expect(privateIssues.length).toBeGreaterThan(0);
    expect(privateIssues.filter((issue) => 'linkedIssueIds' in issue)).toEqual([]);
  });

  // Without this the generator could stop writing links and every gate would stay green.
  it('links some public issues, so the corpus exercises the edge the graph draws', () => {
    const linked = graphIssues.filter((issue) => !issue.isPrivate && (issue.linkedIssueIds?.length ?? 0) > 0);

    expect(linked.length).toBeGreaterThan(0);
  });

  it('never points a link at an issue outside the graph, or at itself', () => {
    const ids = new Set(graphIssues.map((issue) => issue.id));

    for (const issue of graphIssues) {
      for (const linkedId of 'linkedIssueIds' in issue ? (issue.linkedIssueIds ?? []) : []) {
        expect(ids.has(linkedId), `${linkedId} is not a node in the graph`).toBe(true);
        expect(linkedId).not.toBe(issue.id);
      }
    }
  });

  // A relates_to link is reported from both ends; a private issue is the exception, publishing no links to mirror.
  it('mirrors a link between two public issues, and does not for a private one', () => {
    const byId = new Map(graphIssues.map((issue) => [issue.id, issue]));
    let mirrored = 0;
    let toPrivate = 0;

    for (const issue of graphIssues) {
      for (const linkedId of 'linkedIssueIds' in issue ? (issue.linkedIssueIds ?? []) : []) {
        const target = byId.get(linkedId);
        if (target?.isPrivate) {
          toPrivate++;
          continue;
        }
        expect(
          target && 'linkedIssueIds' in target && target.linkedIssueIds?.includes(issue.id),
          `${linkedId} does not link back to ${issue.id}`,
        ).toBe(true);
        mirrored++;
      }
    }

    expect(mirrored).toBeGreaterThan(0);
    expect(toPrivate).toBeGreaterThan(0);
  });
});

const subjectOf = (username: string, seed: number) =>
  buildFixtures(
    buildWorld({ year: 2026, username, instanceUrl: 'https://gitlab.com', capabilities: EVERY_CAPABILITY, seed }),
  ).user_info;

// Fixtures are how the service's store is loaded with more than one report, and it is keyed on
// `user_info.id`. Every other id here comes off a counter that starts again with each world, so two
// of them sharing one is two people the store holds as one.
describe('the subject a fixture world is about', () => {
  it('is a different person from the subject of another world, whatever seed either was built on', () => {
    expect(subjectOf('rebased-demo', 7).id).not.toBe(subjectOf('rebased-reviewer', 7).id);
  });

  it('is the same person on any seed, a username being one account', () => {
    expect(subjectOf('rebased-demo', 7).id).toBe(subjectOf('rebased-demo', 11).id);
  });
});

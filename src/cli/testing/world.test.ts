import { describe, expect, it } from 'vitest';
import { buildWorld, CALIBRATED_WORLD, LANDMARKS_ONLY, MEASURED, WORLD } from './world';

const mean = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((one, other) => one - other);
  return sorted[Math.floor(sorted.length / 2)];
};

/**
 * A world is an input to the reference run, and the reference run is compared byte for byte against
 * a committed capture. Anything that moves the world moves that capture, so the one property every
 * other assertion here rests on is that nothing moves it by itself.
 */
describe('the synthetic world', () => {
  it('builds the same world from the same volumes, so the reference run has one input', () => {
    expect(buildWorld(MEASURED)).toEqual(buildWorld(MEASURED));
  });

  it('builds what the volumes say, so a volume is what a world is changed by', () => {
    const fewer = buildWorld({ ...MEASURED, collaborators: 5, authoredMergeRequests: 3 });

    expect(fewer.collaborators).toHaveLength(5);
    expect(fewer.mergeRequests.filter(({ variant }) => variant === 'Authored')).toHaveLength(3);
  });

  // The landmarks are the two-project world the refusal suites read: one object the subject can
  // reach and one it cannot, named rather than counted. Every volume above them is population.
  it('holds the landmarks whatever the volumes, so a suite that names one finds it at any size', () => {
    for (const world of [WORLD, CALIBRATED_WORLD]) {
      expect(world.projects).toContain(world.openProject);
      expect(world.projects).toContain(world.closedProject);
      expect(world.mergeRequests).toContain(world.openMergeRequest);
      expect(world.mergeRequests).toContain(world.closedMergeRequest);
      expect(world.issues).toContain(world.openIssue);
      expect(world.issues).toContain(world.closedIssue);
    }
  });

  it('is the two named projects and nothing besides when it is given the landmark volumes', () => {
    const landmarks = buildWorld(LANDMARKS_ONLY);

    expect(landmarks.projects).toEqual([landmarks.openProject, landmarks.closedProject]);
    expect(landmarks.mergeRequests).toEqual([landmarks.openMergeRequest, landmarks.closedMergeRequest]);
    expect(landmarks.issues).toEqual([landmarks.openIssue, landmarks.closedIssue, landmarks.foreignIssue]);
    expect(landmarks.collaborators).toEqual([]);
    expect(landmarks.starred).toEqual([]);
  });
});

/**
 * The measurement the whole ticket turns on. A run looks a project up once and remembers it, so a
 * world of two projects answers every later lookup from memory — and an expansion that is a fifth
 * of a real run costs two requests in the synthetic one.
 *
 * The projects come from where they come from in a real account, which is not where it looks: the
 * merge requests sit in a handful of projects and are nearly all cache hits, and the distinct
 * projects arrive one at a time through the stars on the collaborators' profiles.
 */
describe('the projects a calibrated world holds', () => {
  it('holds enough of them that a lookup cache cannot answer from a handful of entries', () => {
    expect(CALIBRATED_WORLD.projects.length).toBeGreaterThan(200);
  });

  it('reaches most of them only through a collaborator’s stars, as a real account does', () => {
    const starred = new Set(CALIBRATED_WORLD.collaborators.flatMap(({ starred }) => starred));
    const worked = new Set(CALIBRATED_WORLD.mergeRequests.map(({ project }) => project));

    expect(starred.size).toBeGreaterThan(worked.size * 10);
  });

  // A subject starring projects nobody else does draws the same empty grid as one starring
  // nothing, so the overlap is the property rather than the count.
  it('gives the subject stars the collaborators share, so there is an overlap to draw', () => {
    const shared = new Set(CALIBRATED_WORLD.collaborators.flatMap(({ starred }) => starred));

    expect(CALIBRATED_WORLD.starred.length).toBeGreaterThan(0);
    expect(CALIBRATED_WORLD.starred.filter((project) => shared.has(project))).toEqual(CALIBRATED_WORLD.starred);
  });

  /**
   * And in projects its records already sit in, which is where the cursor wrapped to rather than
   * anything chosen. Every one is looked up before `user_details` runs, so this world settles the
   * subject's own stars for nothing: classifying only the overlap costs exactly what deleting the
   * panel would, where a real reader pays a lookup for each project they starred that nothing else
   * in their year touches.
   *
   * A gap pinned rather than a property to keep. The recalibration that gives the subject a star of
   * their own is what makes that cost measurable, and deleting this is how it says so.
   */
  it('gives the subject stars in projects its records already sit in, so settling them is free', () => {
    const worked = new Set([
      ...CALIBRATED_WORLD.mergeRequests.map(({ project }) => project),
      ...CALIBRATED_WORLD.issues.map(({ project }) => project),
    ]);

    expect(CALIBRATED_WORLD.starred.filter((project) => worked.has(project))).toEqual(CALIBRATED_WORLD.starred);
  });

  // 186 merge requests over 10 projects, measured. Concentrated on purpose: it says the saving is
  // not in the merge requests' own project lookups, which are hits after the first ten.
  it('concentrates the merge requests in the few projects the subject works in', () => {
    const projects = new Set(CALIBRATED_WORLD.mergeRequests.map(({ project }) => project));

    expect(CALIBRATED_WORLD.mergeRequests.length / projects.size).toBeGreaterThan(10);
  });

  it('gives every record a project the world holds, so a lookup never asks for one that is not there', () => {
    for (const project of [
      ...CALIBRATED_WORLD.mergeRequests.map(({ project }) => project),
      ...CALIBRATED_WORLD.issues.map(({ project }) => project),
      ...CALIBRATED_WORLD.collaborators.flatMap(({ starred }) => starred),
      ...CALIBRATED_WORLD.starred,
    ]) {
      expect(CALIBRATED_WORLD.projects).toContain(project);
    }
  });

  it('gives each project a path and an id of its own, so two of them are never one lookup', () => {
    expect(new Set(CALIBRATED_WORLD.projects.map(({ fullPath }) => fullPath)).size).toBe(
      CALIBRATED_WORLD.projects.length,
    );
    expect(new Set(CALIBRATED_WORLD.projects.map(({ id }) => id)).size).toBe(CALIBRATED_WORLD.projects.length);
  });
});

/**
 * Each figure below is the one measured over the recording named in `world.ts`, and the tolerance
 * is what a draw of this size lands within. A distribution stated by its quantiles reproduces the
 * median exactly and the mean to within a tenth, which is the accuracy the figures were read to.
 *
 * The tails matter as much as the means: a world where every merge request has the median number
 * of pipelines never pages a connection, and a world where no pipeline exceeds a hundred jobs
 * never walks the second page of one.
 */
describe('the volumes a calibrated world is drawn at', () => {
  const mergeRequests = CALIBRATED_WORLD.mergeRequests;

  it('draws 4.81 notes per merge request over a median of 1', () => {
    const notes = mergeRequests.map(({ noteAuthors }) => noteAuthors.length);

    expect(mean(notes)).toBeGreaterThan(3.5);
    expect(mean(notes)).toBeLessThan(6.5);
    expect(median(notes)).toBe(1);
  });

  it('draws 1.72 commits per merge request over a median of 1', () => {
    const commits = mergeRequests.map(({ commitAuthors }) => commitAuthors.length);

    expect(mean(commits)).toBeGreaterThan(1.2);
    expect(mean(commits)).toBeLessThan(2.6);
    expect(median(commits)).toBe(1);
  });

  it('draws 3.65 pipelines per merge request over a median of 3', () => {
    const pipelines = mergeRequests.map((mergeRequest) => mergeRequest.pipelines.length);

    expect(mean(pipelines)).toBeGreaterThan(3);
    expect(mean(pipelines)).toBeLessThan(4.6);
    expect(median(pipelines)).toBe(3);
  });

  // The panel draws one bar per status, so a world of one status renders a chart that cannot show
  // whether the others reach it — and a colour the site does not map goes unseen either way.
  it('gives the pipelines more than one status, so the distribution has more than one bar', () => {
    const statuses = new Set(mergeRequests.flatMap(({ pipelines }) => pipelines.map(({ status }) => status)));

    expect(statuses.size).toBeGreaterThan(1);
    expect(statuses).toContain('SUCCESS');
  });

  // 7 of the 525 on the recording, and the case a total silently read as a zero before.
  it('leaves some pipelines unfinished, reporting no duration', () => {
    const durations = mergeRequests.flatMap(({ pipelines }) => pipelines.map(({ duration }) => duration));

    expect(durations.filter((duration) => duration === null).length).toBeGreaterThan(0);
  });

  // 104 of them, measured, against a page of 100.
  it('gives one merge request family more records than one page holds, so the walk pages', () => {
    const reviewed = mergeRequests.filter(({ variant }) => variant === 'Reviewed');

    expect(reviewed.length).toBeGreaterThan(100);
  });

  /**
   * The widest tolerance here, because this is the shortest draw: 53 collaborators, over a
   * distribution whose top twentieth is five times its mean. The measured figure was read off the
   * same 53, and a mean either side of it says only that the tail landed in a different place.
   */
  it('draws 6.42 starred projects per collaborator over a median of 1', () => {
    const starred = CALIBRATED_WORLD.collaborators.map((collaborator) => collaborator.starred.length);

    expect(mean(starred)).toBeGreaterThan(4);
    expect(mean(starred)).toBeLessThan(9);
    expect(median(starred)).toBe(1);
  });

  it('draws 4.29 notes per issue and 1.66 related merge requests per issue', () => {
    expect(mean(CALIBRATED_WORLD.issues.map(({ noteAuthors }) => noteAuthors.length))).toBeGreaterThan(3);
    expect(mean(CALIBRATED_WORLD.issues.map(({ noteAuthors }) => noteAuthors.length))).toBeLessThan(6);
    expect(
      mean(CALIBRATED_WORLD.issues.map(({ relatedMergeRequests }) => relatedMergeRequests.length)),
    ).toBeGreaterThan(1);
    expect(mean(CALIBRATED_WORLD.issues.map(({ relatedMergeRequests }) => relatedMergeRequests.length))).toBeLessThan(
      2.6,
    );
  });

  // Measured at 216 public, 31 private and 2 internal of the 249 looked up. A world of public
  // projects publishes no redaction, and so proves nothing about the half that withholds.
  it('leaves some projects readable but not public, so both buckets fill', () => {
    const visibilities = new Set(CALIBRATED_WORLD.projects.map(({ visibility }) => visibility));

    expect(visibilities).toContain('public');
    expect(visibilities).toContain('private');
  });

  it('names every author, reviewer and commenter as a collaborator the world can answer for', () => {
    const known = new Set([
      CALIBRATED_WORLD.username,
      ...CALIBRATED_WORLD.collaborators.map(({ username }) => username),
    ]);

    for (const mergeRequest of CALIBRATED_WORLD.mergeRequests) {
      for (const username of [
        mergeRequest.author,
        ...mergeRequest.reviewers,
        ...mergeRequest.noteAuthors,
        ...mergeRequest.commitAuthors,
      ]) {
        expect(known).toContain(username);
      }
    }
  });
});

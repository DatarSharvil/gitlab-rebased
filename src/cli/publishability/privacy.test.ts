import { describe, expect, it, vi } from 'vitest';
import { permissiveDependencies } from '../testing/etl_harness';
import { classify, EPIC, ISSUE, MERGE_REQUEST, PROJECT } from './privacy';

// The four kinds run one sequence, so most of what can go wrong goes wrong for all four at once.
// Each row below is a separate way for the answer, or the reason it gives, to be wrong.

const inAProject = { confidential: false, projectPath: 'open-group/open-project', groupRef: 'open-group' };
const inAGroup = { confidential: false, groupRef: 'gid://gitlab/Group/1' };

const EVERY_SETTING_OFF = { projectPublic: false, issuesPublic: false, mrsPublic: false };

const CHECKS_A_PROJECT = [
  ['an issue', ISSUE, inAProject],
  ['a merge request', MERGE_REQUEST, inAProject],
  ['a starred project', PROJECT, inAProject],
] as const;

const EVERY_KIND = [...CHECKS_A_PROJECT, ['an epic', EPIC, inAGroup]] as const;

describe('classify', () => {
  it.each([
    ['an issue', ISSUE, inAProject, 'Issue is public'],
    ['a merge request', MERGE_REQUEST, inAProject, 'MR is public'],
    ['an epic', EPIC, inAGroup, 'Epic is public'],
    ['a starred project', PROJECT, inAProject, 'Project is public'],
  ])('lets %s through when its project and group are public', async (_kind, kind, facts, reason) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();

    const verdict = await classify(kind, facts, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: false, reason });
  });

  it.each([
    ['an issue', ISSUE, inAProject, 'Issue is confidential'],
    ['an epic', EPIC, inAGroup, 'Epic is confidential'],
  ])('redacts %s flagged confidential without asking anything', async (_kind, kind, facts, reason) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    const askedTheProject = vi.spyOn(projectInfoClient, 'projectPublicSettings');
    const askedTheGroup = vi.spyOn(groupInfoClient, 'isGroupVisible');

    const verdict = await classify(kind, { ...facts, confidential: true }, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: true, reason });
    expect(askedTheProject).not.toHaveBeenCalled();
    expect(askedTheGroup).not.toHaveBeenCalled();
  });

  // Confidentiality is the record's own fact, so it settles the answer before anything it hangs off
  // is even named. Either way the record is redacted; the reason names the flag rather than the gap.
  it('blames the flag, not the missing project, for a confidential issue with neither', async () => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();

    const verdict = await classify(
      ISSUE,
      { confidential: true, projectPath: null, groupRef: null },
      projectInfoClient,
      groupInfoClient,
    );

    expect(verdict).toEqual({ isPrivate: true, reason: 'Issue is confidential' });
  });

  it.each(CHECKS_A_PROJECT)('fails closed on %s with no project to check', async (_kind, kind) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    const askedTheGroup = vi.spyOn(groupInfoClient, 'isGroupVisible');

    const verdict = await classify(
      kind,
      { confidential: false, projectPath: null, groupRef: null },
      projectInfoClient,
      groupInfoClient,
    );

    expect(verdict).toEqual({ isPrivate: true, reason: 'No project' });
    expect(askedTheGroup).not.toHaveBeenCalled();
  });

  it('fails closed on an epic with no group to check', async () => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();

    const verdict = await classify(EPIC, { confidential: false, groupRef: null }, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: true, reason: 'No group' });
  });

  // The project being public is checked before the setting that exposes one kind of record, so the
  // reason names the fact that explains the other rather than a second way of stating it. The two
  // shapes tell that order apart: `projectPublicSettings` only ever answers the first, but the
  // second is what a check running the other way round would report as the record kind's fault.
  it.each([
    ['every setting off, as the client answers', EVERY_SETTING_OFF],
    ['the record kind exposed regardless', { projectPublic: false, issuesPublic: true, mrsPublic: true }],
  ])('blames the project it cannot prove public, with %s', async (_shape, settings) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    vi.spyOn(projectInfoClient, 'projectPublicSettings').mockResolvedValue(settings);

    for (const [, kind] of CHECKS_A_PROJECT) {
      expect(await classify(kind, inAProject, projectInfoClient, groupInfoClient)).toEqual({
        isPrivate: true,
        reason: 'Project is not public',
      });
    }
  });

  // A project can be public and still keep one kind of record to its members.
  it.each([
    ['an issue', ISSUE, { projectPublic: true, issuesPublic: false, mrsPublic: true }, 'Issues are not public'],
    [
      'a merge request',
      MERGE_REQUEST,
      { projectPublic: true, issuesPublic: true, mrsPublic: false },
      'MRs are not public',
    ],
  ])('redacts %s whose public project hides that kind', async (_kind, kind, settings, reason) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    vi.spyOn(projectInfoClient, 'projectPublicSettings').mockResolvedValue(settings);

    const verdict = await classify(kind, inAProject, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: true, reason });
  });

  // A starred project is the project, so the project being public is the whole of its verdict.
  // Every setting a record kind needs beyond that is off here, and it still goes through.
  it('needs nothing beyond the project itself for a starred project', async () => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    vi.spyOn(projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: true,
      issuesPublic: false,
      mrsPublic: false,
    });

    const verdict = await classify(PROJECT, inAProject, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: false, reason: 'Project is public' });
  });

  it('reads the setting for the kind in hand, so a project that hides issues still publishes a merge request', async () => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    vi.spyOn(projectInfoClient, 'projectPublicSettings').mockResolvedValue({
      projectPublic: true,
      issuesPublic: false,
      mrsPublic: true,
    });

    const verdict = await classify(MERGE_REQUEST, inAProject, projectInfoClient, groupInfoClient);

    expect(verdict.isPrivate).toBe(false);
  });

  it.each(EVERY_KIND)('gives the group its own reason for redacting %s', async (_kind, kind, facts) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    vi.spyOn(groupInfoClient, 'isGroupVisible').mockResolvedValue({
      isVisible: false,
      reason: 'Group restricts access by IP range',
    });

    const verdict = await classify(kind, facts, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: true, reason: 'Group restricts access by IP range' });
  });

  // An epic names its group by gid; a project names its own by full path.
  it.each([
    ['an issue', ISSUE, inAProject, 'open-group', 'fullPath'],
    ['a merge request', MERGE_REQUEST, inAProject, 'open-group', 'fullPath'],
    ['an epic', EPIC, inAGroup, 'gid://gitlab/Group/1', 'gid'],
    ['a starred project', PROJECT, inAProject, 'open-group', 'fullPath'],
  ])('addresses the group of %s the way that kind names it', async (_kind, kind, facts, reference, addressedAs) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    const askedTheGroup = vi.spyOn(groupInfoClient, 'isGroupVisible');

    await classify(kind, facts, projectInfoClient, groupInfoClient);

    expect(askedTheGroup).toHaveBeenCalledWith(reference, addressedAs);
  });

  it.each(CHECKS_A_PROJECT)('asks nothing of a group when %s is in a project without one', async (_kind, kind) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    const askedTheGroup = vi.spyOn(groupInfoClient, 'isGroupVisible');

    const verdict = await classify(
      kind,
      { confidential: false, projectPath: 'open-project', groupRef: null },
      projectInfoClient,
      groupInfoClient,
    );

    expect(verdict.isPrivate).toBe(false);
    expect(askedTheGroup).not.toHaveBeenCalled();
  });

  // A round trip to a group cannot change an answer the project has already settled.
  it.each(CHECKS_A_PROJECT)('asks nothing of a group once the project has redacted %s', async (_kind, kind, facts) => {
    const { projectInfoClient, groupInfoClient } = permissiveDependencies();
    vi.spyOn(projectInfoClient, 'projectPublicSettings').mockResolvedValue(EVERY_SETTING_OFF);
    const askedTheGroup = vi.spyOn(groupInfoClient, 'isGroupVisible');

    await classify(kind, facts, projectInfoClient, groupInfoClient);

    expect(askedTheGroup).not.toHaveBeenCalled();
  });
});

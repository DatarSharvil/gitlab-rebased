import { describe, expect, it, vi } from 'vitest';
import { CONTRIBUTION, classify, EPIC, ISSUE, MERGE_REQUEST } from './privacy';

const inAProject = { confidential: false, projectPath: 'open-group/open-project', groupRef: 'open-group' };
const inAGroup = { confidential: false, groupRef: 'gid://gitlab/Group/1' };

const EVERY_SETTING_OFF = { projectPublic: false, issuesPublic: false, mrsPublic: false };
const EVERY_SETTING_ON = { projectPublic: true, issuesPublic: true, mrsPublic: true };

const answering = (
  settings: typeof EVERY_SETTING_ON = EVERY_SETTING_ON,
  group = { isVisible: true, reason: 'public in this test' },
) => {
  const projectInfoClient = { projectPublicSettings: vi.fn(async () => settings) };
  const groupInfoClient = { isGroupVisible: vi.fn(async () => group) };

  return {
    projectInfoClient,
    groupInfoClient,
    askedTheProject: projectInfoClient.projectPublicSettings,
    askedTheGroup: groupInfoClient.isGroupVisible,
  };
};

const CHECKS_A_PROJECT = [
  ['an issue', ISSUE, inAProject],
  ['a merge request', MERGE_REQUEST, inAProject],
  ['a contribution', CONTRIBUTION, inAProject],
] as const;

const EVERY_KIND = [...CHECKS_A_PROJECT, ['an epic', EPIC, inAGroup]] as const;

describe('classify', () => {
  it.each([
    ['an issue', ISSUE, inAProject, 'Issue is public'],
    ['a merge request', MERGE_REQUEST, inAProject, 'MR is public'],
    ['an epic', EPIC, inAGroup, 'Epic is public'],
    ['a contribution', CONTRIBUTION, inAProject, 'Contribution is public'],
  ])('lets %s through when its project and group are public', async (_kind, kind, facts, reason) => {
    const { projectInfoClient, groupInfoClient } = answering();

    const verdict = await classify(kind, facts, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: false, reason });
  });

  it.each([
    ['an issue', ISSUE, inAProject, 'Issue is confidential'],
    ['an epic', EPIC, inAGroup, 'Epic is confidential'],
  ])('redacts %s flagged confidential without asking anything', async (_kind, kind, facts, reason) => {
    const { projectInfoClient, groupInfoClient, askedTheProject, askedTheGroup } = answering();

    const verdict = await classify(kind, { ...facts, confidential: true }, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: true, reason });
    expect(askedTheProject).not.toHaveBeenCalled();
    expect(askedTheGroup).not.toHaveBeenCalled();
  });

  it.each(CHECKS_A_PROJECT)('fails closed on %s with no project to check', async (_kind, kind) => {
    const { projectInfoClient, groupInfoClient, askedTheGroup } = answering();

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
    const { projectInfoClient, groupInfoClient } = answering();

    const verdict = await classify(EPIC, { confidential: false, groupRef: null }, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: true, reason: 'No group' });
  });

  it.each([
    ['every setting off, as the client answers', EVERY_SETTING_OFF],
    ['the record kind exposed regardless', { projectPublic: false, issuesPublic: true, mrsPublic: true }],
  ])('blames the project it cannot prove public, with %s', async (_shape, settings) => {
    const { projectInfoClient, groupInfoClient } = answering(settings);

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
    const { projectInfoClient, groupInfoClient } = answering(settings);

    const verdict = await classify(kind, inAProject, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: true, reason });
  });

  it('needs nothing beyond the project itself for a contribution', async () => {
    const { projectInfoClient, groupInfoClient } = answering({
      projectPublic: true,
      issuesPublic: false,
      mrsPublic: false,
    });

    const verdict = await classify(CONTRIBUTION, inAProject, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: false, reason: 'Contribution is public' });
  });

  it.each(EVERY_KIND)('gives the group its own reason for redacting %s', async (_kind, kind, facts) => {
    const { projectInfoClient, groupInfoClient } = answering(EVERY_SETTING_ON, {
      isVisible: false,
      reason: 'Group restricts access by IP range',
    });

    const verdict = await classify(kind, facts, projectInfoClient, groupInfoClient);

    expect(verdict).toEqual({ isPrivate: true, reason: 'Group restricts access by IP range' });
  });

  it.each([
    ['an issue', ISSUE, inAProject, 'open-group', 'fullPath'],
    ['a merge request', MERGE_REQUEST, inAProject, 'open-group', 'fullPath'],
    ['an epic', EPIC, inAGroup, 'gid://gitlab/Group/1', 'gid'],
    ['a contribution', CONTRIBUTION, inAProject, 'open-group', 'fullPath'],
  ])('addresses the group of %s the way that kind names it', async (_kind, kind, facts, reference, addressedAs) => {
    const { projectInfoClient, groupInfoClient, askedTheGroup } = answering();

    await classify(kind, facts, projectInfoClient, groupInfoClient);

    expect(askedTheGroup).toHaveBeenCalledWith(reference, addressedAs);
  });

  it.each(CHECKS_A_PROJECT)('asks nothing of a group when %s is in a project without one', async (_kind, kind) => {
    const { projectInfoClient, groupInfoClient, askedTheGroup } = answering();

    const verdict = await classify(
      kind,
      { confidential: false, projectPath: 'open-project', groupRef: null },
      projectInfoClient,
      groupInfoClient,
    );

    expect(verdict.isPrivate).toBe(false);
    expect(askedTheGroup).not.toHaveBeenCalled();
  });

  it.each(CHECKS_A_PROJECT)('asks nothing of a group once the project has redacted %s', async (_kind, kind, facts) => {
    const { projectInfoClient, groupInfoClient, askedTheGroup } = answering(EVERY_SETTING_OFF);

    await classify(kind, facts, projectInfoClient, groupInfoClient);

    expect(askedTheGroup).not.toHaveBeenCalled();
  });
});

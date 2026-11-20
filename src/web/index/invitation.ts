import { type ShallowRef, shallowReadonly, shallowRef } from 'vue';
import { sameUsername } from '~/shared/usernames';
import type { LevelId } from './storyLevels';

export interface Invitation {
  readonly href: string;
}

const HOME = '/';

export const invitationFor = (subject: string, viewer: { username: string } | undefined): Invitation | undefined =>
  viewer !== undefined && sameUsername(viewer.username, subject) ? undefined : { href: HOME };

export interface Pill extends Invitation {
  readonly placement: 'boot' | 'level';
}

export const pillOf = (invitation: Invitation | undefined, level: LevelId): Pill | undefined => {
  if (invitation === undefined) return undefined;
  return { ...invitation, placement: level === 'boot' ? 'boot' : 'level' };
};

const held = shallowRef<Invitation>();

export const invite = (invitation: Invitation | undefined): void => {
  held.value = invitation;
};

export const useInvitation = (): Readonly<ShallowRef<Invitation | undefined>> => shallowReadonly(held);

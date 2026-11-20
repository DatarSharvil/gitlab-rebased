import { type ShallowRef, shallowReadonly, shallowRef } from 'vue';
import { sameUsername } from '~/shared/usernames';

export interface Invitation {
  readonly href: string;
}

const HOME = '/';

export const invitationFor = (subject: string, viewer: { username: string } | undefined): Invitation | undefined =>
  viewer !== undefined && sameUsername(viewer.username, subject) ? undefined : { href: HOME };

export interface Pill extends Invitation {
  readonly placement: 'start' | 'level';
}

export const pillOf = (invitation: Invitation | undefined, placement: Pill['placement']): Pill | undefined =>
  invitation === undefined ? undefined : { ...invitation, placement };

const held = shallowRef<Invitation>();

export const invite = (invitation: Invitation | undefined): void => {
  held.value = invitation;
};

export const useInvitation = (): Readonly<ShallowRef<Invitation | undefined>> => shallowReadonly(held);

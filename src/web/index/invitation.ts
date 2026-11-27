import { type ComputedRef, computed, shallowRef } from 'vue';
import { sameUsername } from '~/shared/usernames';

export interface Invitation {
  readonly href: string;
}

export const HOME_PAGE = '/';

export type Reader = 'owner' | 'visitor';

export const readerOf = (subject: string, viewer: { username: string } | undefined): Reader =>
  viewer !== undefined && sameUsername(viewer.username, subject) ? 'owner' : 'visitor';

export interface Pill extends Invitation {
  readonly placement: 'start' | 'level';
}

export const pillOf = (invitation: Invitation | undefined, placement: Pill['placement']): Pill | undefined =>
  invitation === undefined ? undefined : { ...invitation, placement };

const reader = shallowRef<Reader>();

export const meet = (met: Reader | undefined): void => {
  reader.value = met;
};

export const useInvitation = (): ComputedRef<Invitation | undefined> =>
  computed(() => (reader.value === 'visitor' ? { href: HOME_PAGE } : undefined));

export const useOwning = (): ComputedRef<boolean> => computed(() => reader.value === 'owner');

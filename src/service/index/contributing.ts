export const GITLAB_COM = 'https://gitlab.com';
const PLATFORM = 'https://contributors.gitlab.com/';

export interface ContributingLine {
  readonly lead: string;
  readonly link: string;
  readonly href: string;
  readonly contentType: 'join' | 'level_up';
}

const linkIn = (now: number): string => {
  const url = new URL(PLATFORM);

  url.searchParams.set('utm_source', 'gitlab-rebased');
  url.searchParams.set('utm_medium', 'referral');
  url.searchParams.set('utm_campaign', `rebased-${new Date(now).getUTCFullYear()}`);
  return url.href;
};

export const contributingLine = (
  instanceUrl: string | undefined,
  signedIn: boolean,
  now: number,
): ContributingLine | undefined => {
  if (instanceUrl === undefined || new URL(instanceUrl).origin !== GITLAB_COM) return undefined;
  const href = linkIn(now);

  return signedIn
    ? { lead: 'Level up:', link: 'contribute to GitLab itself.', href, contentType: 'level_up' }
    : { lead: 'No GitLab account yet?', link: 'Start contributing to GitLab.', href, contentType: 'join' };
};

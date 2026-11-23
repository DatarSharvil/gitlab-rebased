export const GITLAB_COM = 'https://gitlab.com';

export const onGitLabCom = (instanceUrl: string | undefined): boolean =>
  instanceUrl !== undefined && URL.canParse(instanceUrl) && new URL(instanceUrl).origin === GITLAB_COM;

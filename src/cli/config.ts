export interface ETLConfig {
  token: string;
  instanceUrl: string;
  username: string;
  year: number;
  publicOnly: boolean;
}

export const INCLUDE_PRIVATE_OPTION = 'includePrivate';

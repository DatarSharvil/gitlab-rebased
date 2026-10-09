export interface ETLConfig {
  instanceUrl: string;
  username: string;
  year: number;
  publicOnly: boolean;
}

export const INCLUDE_PRIVATE_OPTION = 'includePrivate';

export interface ETLConfig {
  token: string;
  instanceUrl: string;
  username: string;
  year: number;
  publicOnly: boolean;
}

export const PUBLIC_ONLY_OPTION = 'publicOnly' satisfies keyof ETLConfig;

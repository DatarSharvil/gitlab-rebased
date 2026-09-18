export interface ETLConfig {
  token: string;
  instanceUrl: string;
  username: string;
  year: number;
  /** Lifts the ownership check and empties every private bucket, so the two agree whoever the token is. */
  publicOnly: boolean;
}

export const PUBLIC_ONLY_OPTION = 'publicOnly' satisfies keyof ETLConfig;

export interface ETLConfig {
  token: string;
  instanceUrl: string;
  username: string;
  year: number;
  /** Lifts the ownership check and empties every private bucket, so the two agree whoever the token is. */
  publicOnly: boolean;
}

// Commander builds the flag from this and the ownership failure tells the user to pass it, so the
// two cannot come to disagree about its spelling.
export const PUBLIC_ONLY_OPTION = 'publicOnly' satisfies keyof ETLConfig;

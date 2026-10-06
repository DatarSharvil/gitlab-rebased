import { databaseUrl, pooled } from '../serving/store';

export interface PrivatePart {
  readonly account: number;
  readonly year: string;
  readonly part: unknown;
}

export interface PrivateWork {
  find(account: number, year: string): Promise<unknown>;
  save(held: PrivatePart): Promise<void>;
  close(): Promise<void>;
}

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS private_work (
    account bigint NOT NULL,
    year    text NOT NULL,
    part    text NOT NULL,
    PRIMARY KEY (account, year)
  );
`;

const SAVE = `
  INSERT INTO private_work (account, year, part) VALUES ($1, $2, $3)
  ON CONFLICT (account, year) DO UPDATE SET part = excluded.part
`;

const FIND = 'SELECT part FROM private_work WHERE account = $1 AND year = $2';

export const openPrivateWork = (url: string = databaseUrl()): PrivateWork => {
  const { asked, close } = pooled(url, SCHEMA);

  return {
    save: async ({ account, year, part }) => void (await asked(SAVE, [account, year, JSON.stringify(part)])),
    find: async (account, year) => {
      const [row] = await asked(FIND, [account, year]);

      return row === undefined ? undefined : JSON.parse(String(row.part));
    },
    close,
  };
};

let opened: PrivateWork | undefined;

export const thePrivateWork = (): PrivateWork => (opened ??= openPrivateWork());

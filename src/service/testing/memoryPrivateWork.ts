import type { PrivatePart, PrivateWork } from '../private/work';

export const aPrivateWork = (...parts: PrivatePart[]): PrivateWork => {
  const held = new Map<string, string>();
  const put = ({ account, year, part }: PrivatePart) => void held.set(`${account}/${year}`, JSON.stringify(part));

  for (const part of parts) put(part);

  return {
    save: async (part) => put(part),
    find: async (account, year) => {
      const part = held.get(`${account}/${year}`);

      return part === undefined ? undefined : JSON.parse(part);
    },
    close: async () => undefined,
  };
};

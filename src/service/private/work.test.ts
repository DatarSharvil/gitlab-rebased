import { afterEach, describe, expect, it } from 'vitest';
import { aPrivateWork } from '../testing/memoryPrivateWork';
import { ownSchema } from '../testing/storeDouble';
import { openPrivateWork, type PrivateWork } from './work';

const opened: PrivateWork[] = [];

afterEach(async () => {
  for (const work of opened.splice(0)) await work.close();
});

const inPostgres = async (): Promise<PrivateWork> => {
  const schema = await ownSchema();
  const work = openPrivateWork(schema.url);

  return { ...work, close: () => work.close().then(schema.drop) };
};

describe.each([
  ['in memory', async () => aPrivateWork()],
  ['in Postgres', inPostgres],
])('the private work held %s', (_where, holding) => {
  const held = async (): Promise<PrivateWork> => {
    const work = await holding();

    opened.push(work);
    await work.save({ account: 1, year: '2026', part: { issues: { privateIssues: ['one'] } } });
    await work.save({ account: 1, year: '2025', part: { issues: { privateIssues: ['earlier'] } } });
    await work.save({ account: 2, year: '2026', part: { issues: { privateIssues: ['bob’s'] } } });
    return work;
  };

  it('finds the part of each subject’s account and year, and none of another', async () => {
    const work = await held();

    expect(await work.find(1, '2026')).toEqual({ issues: { privateIssues: ['one'] } });
    expect(await work.find(1, '2025')).toEqual({ issues: { privateIssues: ['earlier'] } });
    expect(await work.find(2, '2026')).toEqual({ issues: { privateIssues: ['bob’s'] } });
    expect([await work.find(3, '2026'), await work.find(1, '2019')]).toEqual([undefined, undefined]);
  });

  it('replaces a year’s part when it is sent again', async () => {
    const work = await held();

    await work.save({ account: 1, year: '2026', part: { issues: { privateIssues: ['again'] } } });

    expect(await work.find(1, '2026')).toEqual({ issues: { privateIssues: ['again'] } });
  });
});

import { describe, expect, it } from 'vitest';
import { UNSCOPED } from '~/cli/census';
import { gather } from '~/cli/gather';
import { toMemory } from '~/cli/run/sink';
import { gitlabDouble, NOTHING_FOREIGN_IS_READABLE } from '~/cli/testing/gitlab_double';
import { silentLogger } from '~/cli/testing/silent_logger';
import { CALIBRATED_WORLD } from '~/cli/testing/world';
import { joined, privatePart } from './part';

const runOf = async (publicOnly: boolean) => {
  const sink = toMemory();
  const { instanceUrl, username, year } = CALIBRATED_WORLD;

  await gather({
    transport: gitlabDouble(NOTHING_FOREIGN_IS_READABLE, CALIBRATED_WORLD),
    config: { instanceUrl, username, year, publicOnly },
    sink,
    logger: silentLogger(),
    scope: UNSCOPED,
  });
  return sink.report();
};

const unordered = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map((one) => JSON.stringify(unordered(one))).sort();
  if (typeof value !== 'object' || value === null) return value;

  return Object.fromEntries(Object.entries(value).map(([key, held]) => [key, unordered(held)]));
};

describe('the private part of a run', () => {
  it('gives back the run over the calibrated world, joined onto the public-only run of its year', async () => {
    const [publicOnly, run] = [await runOf(true), await runOf(false)];

    expect(unordered(joined(publicOnly, privatePart(run)))).toEqual(unordered(run));
  });
});

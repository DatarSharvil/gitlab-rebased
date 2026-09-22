import { describe, expect, it } from 'vitest';
import { PUBLISHED_FILES } from '../published_data';
import { permissiveDependencies } from '../testing/etl_harness';
import { silentLogger } from '../testing/silent_logger';
import { processorsFor } from './etl';
import { inRunOrder } from './run_order';

const theRun = () => {
  const { logger: _logger, capabilities: _capabilities, ...dependencies } = permissiveDependencies();

  return processorsFor(dependencies, silentLogger());
};

const gathered = () => theRun().map(({ gathers }) => gathers);

describe('what the processors of a run declare', () => {
  it('is one name each, and between them every file the site is built from', () => {
    const names = gathered().map(({ set }) => set);

    expect(new Set(names).size, 'two processors gathering one name are two answers to what it holds').toBe(
      names.length,
    );
    expect(names.filter((name) => PUBLISHED_FILES.includes(name as never)).sort()).toEqual([...PUBLISHED_FILES].sort());
  });

  it('says a name is published to nothing only where the site is not built from it', () => {
    const disagreeing = gathered().filter(
      ({ set, published }) => PUBLISHED_FILES.includes(set as never) === (published === false),
    );

    expect(
      disagreeing.map(({ set }) => set),
      'a name the site is built from must reach the sink, and a name it is not must not: `published: false` belongs to exactly the second.',
    ).toEqual([]);
  });

  it('takes only what something in the run gathers, so the order can be derived from it at all', () => {
    const names = new Set(gathered().map(({ set }) => set));
    const unmet = theRun().flatMap(({ takes, gathers }) =>
      takes.filter((name) => !names.has(name)).map((name) => `${gathers.set} takes ${name}`),
    );

    expect(unmet).toEqual([]);
  });

  it('puts the probe first, every other processor taking what it gathers', () => {
    const [first, ...rest] = inRunOrder(theRun());

    expect(first?.gathers.set).toBe('run_capabilities');
    expect(rest.filter(({ takes }) => !takes.includes('run_capabilities')).map(({ gathers }) => gathers.set)).toEqual([
      'user_info',
      'groups',
      'user_details',
    ]);
  });

  it('orders the run exactly as the array it is built in, so no run moved when the order became derived', () => {
    const built = theRun().map(({ gathers }) => gathers.set);

    expect(inRunOrder(theRun()).map(({ gathers }) => gathers.set)).toEqual(built);
  });

  it('is the run the reference capture was taken from', () => {
    expect(inRunOrder(theRun()).map(({ gathers }) => gathers.set)).toEqual([
      'run_capabilities',
      'user_info',
      'groups',
      'epics',
      'issues',
      'assigned_merge_requests',
      'reviewed_merge_requests',
      'authored_merge_requests',
      'network_graph',
      'user_details',
    ]);
  });
});

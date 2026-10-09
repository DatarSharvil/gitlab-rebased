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

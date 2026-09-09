import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import vitestConfig from '../../vitest.config';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const coverage = vitestConfig.test?.coverage;

async function unitTestsCoveragePattern(): Promise<RegExp> {
  const ci = await readFile(join(repoRoot, '.gitlab-ci.yml'), 'utf8');
  const job = ci.split(/^unit-tests:$/m)[1]?.split(/^\S/m)[0] ?? '';
  const declared = job.match(/^\s*coverage:\s*'\/(.*)\/'$/m)?.[1];

  if (!declared) throw new Error('the unit-tests job declares no `coverage:` pattern');
  return new RegExp(declared);
}

describe('the CI coverage number', () => {
  // The pattern scrapes the `text` reporter's summary table, so dropping that reporter costs the
  // merge request widget its figure without failing anything.
  it('is scraped from a report the run still prints', () => {
    expect(coverage?.reporter).toContain('text');
  });

  it('is read from the first column of the summary row', async () => {
    const summaryRow = 'All files          |   11.11 |    22.22 |   33.33 |   44.44 |';

    expect((await unitTestsCoveragePattern()).exec(summaryRow)?.[1]).toBe('11.11');
  });

  it('is the statements figure, which is the metric the floors enforce', () => {
    expect(coverage?.thresholds).toHaveProperty('statements');
  });
});

import { describe, expect, it } from 'vitest';
import { fromDirectory, readPublishedData } from '~/cli/published_data';
import { EXPECTED_DIR } from '~/cli/reference/run';
import { SITE_PAGES } from '../components/sitePages';
import { PAGE_DATA } from './pageData';

describe('page data', () => {
  it('is computed for every page of a report, and for nothing else', () => {
    expect(Object.keys(PAGE_DATA).sort()).toEqual(SITE_PAGES.map(({ path }) => path).sort());
  });

  it('is held as JSON without losing anything Astro would serialise of it, for the reference report', async () => {
    const reference = await readPublishedData(fromDirectory(EXPECTED_DIR));

    for (const compute of Object.values(PAGE_DATA)) {
      expect(JSON.parse(JSON.stringify(compute(reference)))).toStrictEqual(compute(reference));
    }
  });
});

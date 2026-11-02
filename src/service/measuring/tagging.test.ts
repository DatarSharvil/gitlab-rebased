import { describe, expect, it } from 'vitest';
import { pageTold } from './tagging';

const SITE = 'https://rebased.gitlab.com';

describe('what Google is told about a page', () => {
  it.each([
    ['the homepage', '/', '/'],
    ['a report', '/alice/2025', '/:subject/2025'],
    ['a page of a report', '/alice/2025/dashboard', '/:subject/2025/dashboard'],
    ['a page no report has', '/alice/2025/somewhere', '/:subject/2025/:page'],
    ['a year that is not one', '/alice/latest', '/:subject/:year'],
    ['a subject with no year', '/alice', '/:subject'],
  ])('names %s by its route and year, never its subject', (_page, path, route) => {
    const told = pageTold(`${SITE}${path}`, '');

    expect(told).toEqual({ page_location: `${SITE}${route}`, page_title: route, page_referrer: '' });
  });

  it('keeps the campaign and ad click parameters, and drops every other one', () => {
    const told = pageTold(
      `${SITE}/alice/2025?utm_source=linkedin&utm_campaign=rebased-2025&gclid=a1&gbraid=b2&wbraid=c3&_gl=d4&from=alice`,
      '',
    );

    expect(told.page_location).toBe(
      `${SITE}/:subject/2025?utm_source=linkedin&utm_campaign=rebased-2025&gclid=a1&gbraid=b2&wbraid=c3&_gl=d4`,
    );
  });

  it('names a page here that linked to it by its route, and another site by its origin alone', () => {
    expect(pageTold(`${SITE}/alice/2025/data`, `${SITE}/alice/2025`).page_referrer).toBe(`${SITE}/:subject/2025`);
    expect(pageTold(`${SITE}/alice/2025`, 'https://www.linkedin.com/in/alice/').page_referrer).toBe(
      'https://www.linkedin.com/',
    );
  });
});

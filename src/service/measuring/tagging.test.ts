import { describe, expect, it } from 'vitest';
import { MEASURED } from '~/web/components/measure';
import { pageTold, tagThePage } from './tagging';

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

const aTaggedPage = () => {
  const document = Object.assign(new EventTarget(), {
    referrer: '',
    head: { append: () => undefined },
    createElement: () => ({ setAttribute: () => undefined }),
  });
  const page = { location: { href: `${SITE}/alice/2025?traffic_type=internal` }, document, dataLayer: [] };
  const held = new Map<string, string>();

  tagThePage(
    page as unknown as Window,
    { container: 'GTM-TEST', consentDomain: 'test' },
    { getItem: (key) => held.get(key) ?? null, setItem: (key, value) => void held.set(key, value) },
  );
  return {
    measured: (name: string, params: Record<string, unknown>) =>
      document.dispatchEvent(new CustomEvent(MEASURED, { detail: { name, params } })),
    pushed: () => page.dataLayer.slice(1),
  };
};

const NOTHING_SET = {
  method: undefined,
  content_type: undefined,
  placement: undefined,
  from: undefined,
  traffic_type: 'internal',
};

describe('what Google is told about a moment', () => {
  it('sets every allowed key on each push, and pushes only values from its fixed lists', () => {
    const { measured, pushed } = aTaggedPage();

    measured('share', { method: 'copy', content_type: 'card', username: 'alice' });
    measured('share', { method: 'alice', content_type: 'card' });
    measured('/alice/2025', {});
    measured('page_takedown', { page_location: `${SITE}/alice/2025` });

    expect(pushed()).toStrictEqual([
      { ...NOTHING_SET, event: 'rebased.share', method: 'copy', content_type: 'card' },
      { ...NOTHING_SET, event: 'rebased.page_takedown' },
    ]);
  });

  it('tells where a visitor was invited to play their own, and which contributor line they followed', () => {
    const { measured, pushed } = aTaggedPage();

    measured('create_own', { placement: 'start' });
    measured('create_own', { placement: 'boot' });
    measured('contribute_open', { placement: 'home', content_type: 'level_up' });

    expect(pushed()).toStrictEqual([
      { ...NOTHING_SET, event: 'rebased.create_own', placement: 'start' },
      { ...NOTHING_SET, event: 'rebased.contribute_open', placement: 'home', content_type: 'level_up' },
    ]);
  });

  it('tells which way a reader left the start screen', () => {
    const { measured, pushed } = aTaggedPage();

    measured('story_start', { from: 'level' });
    measured('story_start', { from: 'big-climb' });
    measured('dashboard_open', { content_type: 'dashboard' });

    expect(pushed()).toStrictEqual([
      { ...NOTHING_SET, event: 'rebased.story_start', from: 'level' },
      { ...NOTHING_SET, event: 'rebased.dashboard_open', content_type: 'dashboard' },
    ]);
  });
});

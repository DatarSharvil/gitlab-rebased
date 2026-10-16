import { mkdirSync, writeFileSync } from 'node:fs';
import { type Page, test } from '@playwright/test';
import { PASSWORD_FIELD } from '~/service/gating/gate';
import type { RunState } from '~/service/running/queue';
import { GATE_PASSWORD, gatedUrl } from './gated';
import { subject, year } from './served_pages';

const OUT = 'tmp/service-gallery';
const BROWSER_GATHER = 'http://localhost:4325';

const A_VIEWER = {
  id: 1,
  username: 'a-viewer',
  name: 'A Viewer',
  avatarUrl: null,
  webUrl: 'https://gitlab.example/a-viewer',
  joinedAt: '2019-03-01T00:00:00Z',
};

const YEARS = [
  { year: '2025', at: '/a-viewer/2025' },
  { year: '2024', at: '/a-viewer/2024' },
];

const IN_AN_HOUR = new Date(Date.now() + 3_600_000).toISOString();

const seated = (page: Page) =>
  page.route('**/session', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: { viewer: A_VIEWER, expiresIn: 3600 } })
      : route.fulfill({ status: 204 }),
  );

const holding = (page: Page, years: readonly object[]) =>
  page.route('**/years', (route) => route.fulfill({ json: { years } }));

const queueAnswers = (page: Page, answer: RunState | { status: number; refused: string }) =>
  page.route('**/runs**', (route) =>
    'refused' in answer
      ? route.fulfill({ status: answer.status, json: { refused: answer.refused } })
      : route.fulfill({ json: answer }),
  );

const unlock = async (page: Page) => {
  await page.goto(`${gatedUrl()}/unlock`);
  await page.getByLabel('Password').fill(GATE_PASSWORD);
  await page.getByRole('button', { name: 'Unlock' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/unlock'));
};

const gatheringAsked = async (page: Page, answer: Parameters<typeof queueAnswers>[1]) => {
  await seated(page);
  await holding(page, []);
  await queueAnswers(page, answer);
  await page.goto('/');
  await page.getByRole('button', { name: /^Gather my \d{4}/ }).click();
};

interface Variation {
  readonly name: string;
  readonly page: string;
  readonly show: (page: Page) => Promise<unknown>;
}

const VARIATIONS: Variation[] = [
  { name: 'Signed out', page: 'Sign-in', show: (page) => page.goto('/') },
  {
    name: 'Asking who is signed in',
    page: 'Sign-in',
    show: async (page) => {
      await page.route('**/session', () => new Promise(() => {}));
      await page.goto('/');
    },
  },
  {
    name: 'No sign-in offered',
    page: 'Sign-in',
    show: async (page) => {
      await unlock(page);
      await page.goto(`${gatedUrl()}/`);
    },
  },
  {
    name: 'Signed in, nothing held',
    page: 'Sign-in',
    show: async (page) => {
      await seated(page);
      await holding(page, []);
      await page.goto('/');
    },
  },
  {
    name: 'Signed in, years held',
    page: 'Sign-in',
    show: async (page) => {
      await seated(page);
      await holding(page, YEARS);
      await page.goto('/');
      await page.getByText('My years (2)').click();
    },
  },
  {
    name: 'Confirming a delete',
    page: 'Sign-in',
    show: async (page) => {
      await seated(page);
      await holding(page, YEARS);
      await page.goto('/');
      await page.getByText('My years (2)').click();
      await page.getByRole('button', { name: 'Delete my 2025' }).click();
    },
  },
  {
    name: 'Run queued',
    page: 'Sign-in',
    show: (page) => gatheringAsked(page, { state: 'queued', position: 3 }),
  },
  {
    name: 'Run running',
    page: 'Sign-in',
    show: (page) => gatheringAsked(page, { state: 'running', sets: 4, of: 11 }),
  },
  {
    name: 'Run waiting on GitLab',
    page: 'Sign-in',
    show: (page) => gatheringAsked(page, { state: 'waiting', until: IN_AN_HOUR, sets: 4, of: 11 }),
  },
  {
    name: 'Run stored',
    page: 'Sign-in',
    show: (page) => gatheringAsked(page, { state: 'stored', at: '/a-viewer/2026' }),
  },
  {
    name: 'Run stopped',
    page: 'Sign-in',
    show: (page) => gatheringAsked(page, { state: 'stopped' }),
  },
  {
    name: 'Run refused',
    page: 'Sign-in',
    show: (page) => gatheringAsked(page, { status: 429, refused: 'Ask again in ten minutes.' }),
  },
  { name: 'Returned with no sign-in pending', page: 'Authorised', show: (page) => page.goto('/authorised') },
  {
    name: 'Refused by GitLab',
    page: 'Authorised',
    show: (page) => page.goto('/authorised?error=access_denied'),
  },
  {
    name: 'Signed out',
    page: 'Report',
    show: async (page) => page.goto(`/${await subject()}/${year()}/stats`),
  },
  {
    name: 'Viewer menu open',
    page: 'Report',
    show: async (page) => {
      await seated(page);
      await page.goto(`/${await subject()}/${year()}/stats`);
      await page.getByRole('button', { name: `Signed in as @${A_VIEWER.username}` }).click();
    },
  },
  {
    name: 'Nobody held',
    page: 'No report',
    show: (page) => page.goto('/nobody-the-store-holds/2019'),
  },
  {
    name: 'Other years held',
    page: 'No report',
    show: async (page) => page.goto(`/${await subject()}/2019`),
  },
  { name: 'Asking', page: 'Unlock', show: (page) => page.goto(`${gatedUrl()}/unlock`) },
  {
    name: 'Wrong password',
    page: 'Unlock',
    show: async (page) => {
      await page.goto(`${gatedUrl()}/unlock`);
      await page.getByLabel('Password').fill('not-the-password');
      await page.getByRole('button', { name: 'Unlock' }).click();
    },
  },
  {
    name: 'Forms',
    page: 'Operator',
    show: async (page) => {
      await unlock(page);
      await page.goto(`${gatedUrl()}/operator`);
    },
  },
  {
    name: 'Recent runs',
    page: 'Operator',
    show: async (page) => {
      await unlock(page);
      await page.goto(`${gatedUrl()}/operator`);
      await page.locator('#recent-password').fill(GATE_PASSWORD);
      await page.getByRole('button', { name: 'List', exact: true }).click();
    },
  },
  {
    name: 'Refused',
    page: 'Operator',
    show: async (page) => {
      await unlock(page);
      await page.goto(`${gatedUrl()}/operator?refused=${PASSWORD_FIELD}`);
    },
  },
  {
    name: 'Runs queued',
    page: 'Operator',
    show: async (page) => {
      await unlock(page);
      await page.goto(`${gatedUrl()}/operator?asked=4&queued=3&cooling=1`);
    },
  },
  {
    name: 'Store wiped',
    page: 'Operator',
    show: async (page) => {
      await unlock(page);
      await page.goto(`${gatedUrl()}/operator?reports=3&gathers=5&runSets=40&sessions=2&dropped=1`);
    },
  },
  { name: 'Signed out', page: 'Gather in browser', show: (page) => page.goto(`${BROWSER_GATHER}/gather`) },
  {
    name: 'Signed in',
    page: 'Gather in browser',
    show: async (page) => {
      await seated(page);
      await page.goto(`${BROWSER_GATHER}/gather`);
    },
  },
];

const fileOf = ({ page, name }: Variation, scheme: string) =>
  `${`${page}-${name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${scheme}.png`;

const SCHEMES = ['light', 'dark'] as const;

mkdirSync(OUT, { recursive: true });

for (const colorScheme of SCHEMES) {
  test.describe(colorScheme, () => {
    test.use({ colorScheme });

    for (const variation of VARIATIONS) {
      test(`${variation.page}: ${variation.name}`, async ({ page }) => {
        await variation.show(page);
        await page.waitForLoadState('load');
        await page.evaluate(() => document.fonts.ready);
        await page.waitForTimeout(500);
        await page.screenshot({ path: `${OUT}/${fileOf(variation, colorScheme)}`, fullPage: true });
      });
    }
  });
}

test.afterAll(() => {
  const rows = VARIATIONS.map(
    (variation) =>
      `<section><h2>${variation.page} · ${variation.name}</h2><div>${SCHEMES.map(
        (scheme) => `<img src="${fileOf(variation, scheme)}" alt="${scheme}" loading="lazy">`,
      ).join('')}</div></section>`,
  ).join('\n');

  writeFileSync(
    `${OUT}/index.html`,
    `<!doctype html><meta charset="utf-8"><title>Service pages</title>
<style>body{font:14px system-ui;margin:24px;background:#888}section{margin-bottom:32px}h2{font-size:16px}div{display:grid;grid-template-columns:1fr 1fr;gap:12px}img{width:100%;border:1px solid #0003}</style>
${rows}`,
  );
});

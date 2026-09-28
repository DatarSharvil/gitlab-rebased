import { createHash } from 'node:crypto';
import { test as base } from '@playwright/test';

const A_PROXY = '10.0.0.1';

export const test = base.extend<{ forwardedFor: string }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture depends on off this pattern.
  forwardedFor: async ({}, use, { testId }) => {
    const hash = createHash('sha256').update(testId).digest('hex');

    await use(`2001:db8::${hash.slice(0, 4)}:${hash.slice(4, 8)}, ${A_PROXY}`);
  },
  // A header the instance stub has not allowed makes a browser refuse the page's own requests to it.
  context: async ({ context, baseURL, forwardedFor }, use) => {
    await context.route(`${baseURL}/**`, (route) =>
      route.continue({ headers: { ...route.request().headers(), 'x-forwarded-for': forwardedFor } }),
    );
    await use(context);
  },
  request: async ({ playwright, baseURL, forwardedFor }, use) => {
    const request = await playwright.request.newContext({ baseURL, extraHTTPHeaders: { 'x-forwarded-for': forwardedFor } }); // biome-ignore format: one call a line

    await use(request);
    await request.dispose();
  },
});

export { expect } from '@playwright/test';

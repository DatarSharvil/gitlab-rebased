import type { Page } from '@playwright/test';

export interface Hop {
  readonly left: readonly string[];
  readonly arrived: readonly string[];
  readonly animated: readonly string[];
}

const theNextHop = () =>
  new Promise<Hop>((resolve) => {
    const named = () =>
      [...document.querySelectorAll('body *')].flatMap((element) => {
        const name = getComputedStyle(element).viewTransitionName;

        return name !== 'none' && element.getClientRects().length > 0 ? [name] : [];
      });
    let left: string[] = [];
    let arrived: string[] = [];

    document.addEventListener('astro:after-swap', () => (arrived = named()), { once: true });
    document.addEventListener(
      'astro:before-swap',
      (event) => {
        left = named();
        const { viewTransition } = event as Event & { viewTransition: ViewTransition };

        viewTransition.ready.then(
          () =>
            resolve({
              left,
              arrived,
              animated: document
                .getAnimations()
                .flatMap(({ effect }) => (effect as KeyframeEffect | null)?.pseudoElement ?? [])
                .filter((on) => on.startsWith('::view-transition')),
            }),
          () => resolve({ left, arrived, animated: ['skipped'] }),
        );
      },
      { once: true },
    );
  });

export const nextHop = (page: Page): Promise<Hop> => page.evaluate(theNextHop);

export const markLoaded = (page: Page): Promise<void> =>
  page.evaluate(() => void Reflect.set(window, 'notReloaded', true));

export const notReloaded = (page: Page): Promise<boolean> => page.evaluate(() => 'notReloaded' in window);

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readPublishedData } from '~/cli/published_data';

export const subject = async (): Promise<string> => (await readPublishedData()).user_info.username;

export const year = (): string => {
  const path = join(dirname(fileURLToPath(import.meta.url)), '..', '.env');
  const found = /^PUBLIC_GITLAB_YEAR=(.*)$/m.exec(readFileSync(path, 'utf8'))?.[1]?.trim();

  if (!found) throw new Error(`${path} has no PUBLIC_GITLAB_YEAR — run \`pnpm fixtures:generate\` first`);
  return found;
};

// A function handed to page.evaluate runs in the browser: it cannot call anything defined in Node.
export function paintedIslands(): number {
  return [...document.querySelectorAll('astro-island')].filter((island) =>
    [...island.children].some((child) => {
      const box = child.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    }),
  ).length;
}

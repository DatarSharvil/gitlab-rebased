import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { ICONS } from './icon';

const require = createRequire(import.meta.url);
const { icons } = JSON.parse(readFileSync(require.resolve('@gitlab/svgs/dist/icons.json'), 'utf8')) as {
  icons: string[];
};

describe('ICONS', () => {
  it('names only icons the @gitlab/svgs sprite carries', () => {
    expect(ICONS.filter((name) => !icons.includes(name))).toEqual([]);
  });
});

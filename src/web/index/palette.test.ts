import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';
import { BG, css, NEUTRAL_1000 } from './palette';

const tokens = (file: string) =>
  readFileSync(createRequire(import.meta.url).resolve(`@gitlab/ui/src/tokens/build/css/${file}`), 'utf8');

describe('the story’s base', () => {
  it.each(['tokens.css', 'tokens.dark.css'])('falls back to the neutral 1000 token of %s where no page is', (file) => {
    const [, token] = /--gl-color-neutral-1000: (#[0-9a-f]{6});/i.exec(tokens(file)) ?? [];
    const hex = `#${NEUTRAL_1000.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
    expect(hex).toBe(token?.toLowerCase());
    expect(css(BG)).toBe(css(NEUTRAL_1000));
  });
});

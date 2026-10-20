import { describe, expect, it } from 'vitest';
import { sourcesOf } from './tree';

const CAPITALS = /(?<![\w-])gl-uppercase(?![\w-])|text-transform:\s*uppercase/;

describe('sentence case', () => {
  it('is how every label reads: nothing sets text in capitals with gl-uppercase or text-transform', () => {
    const shouting = [...sourcesOf('web'), ...sourcesOf('service')]
      .filter(({ source }) => CAPITALS.test(source))
      .map(({ name }) => name);
    expect(shouting).toEqual([]);
  });
});

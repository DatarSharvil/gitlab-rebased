import { describe, expect, it } from 'vitest';
import { httpUrlSchema } from './httpUrlSchema';

const coerced = (value: string) => httpUrlSchema.parse(value);

describe('httpUrlSchema', () => {
  it.each([
    ['javascript:alert(origin)', 'the one scheme that is a live navigation sink'],
    ['//evil.example.com/', 'a scheme-relative URL is not an http(s) URL'],
    ['', 'the empty string was already the value an absent URL takes'],
  ])('coerces %j to an empty string — %s', (poisoned) => {
    expect(coerced(poisoned)).toBe('');
  });

  it.each([
    'https://gitlab.example.com/open-group/open-project/-/issues/1',
    'http://gitlab.example.com/open-group/open-project/-/issues/1',
    'HTTPS://gitlab.example.com/open-group/open-project/-/issues/1',
  ])('passes %j through unchanged', (url) => {
    expect(coerced(url)).toBe(url);
  });

  it('rejects an address longer than any GitLab links a record at', () => {
    expect(httpUrlSchema.safeParse(`https://gitlab.example.com/${'x'.repeat(2048)}`).success).toBe(false);
  });
});

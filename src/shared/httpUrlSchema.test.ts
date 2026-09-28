import { describe, expect, it } from 'vitest';
import { httpUrlSchema } from './httpUrlSchema';

const coerced = (value: string) => httpUrlSchema.parse(value);

describe('httpUrlSchema', () => {
  it.each([
    ['javascript:alert(origin)', 'the one scheme that is a live navigation sink'],
    ['JaVaScRiPt:alert(origin)', 'scheme matching is case-insensitive'],
    ['java\tscript:alert(origin)', 'the parser strips tabs before matching the scheme'],
    ['data:text/html,<script>alert(origin)</script>', 'inert in this tree today, and not worth publishing'],
    ['vbscript:msgbox(1)', 'inert in this tree today, and not worth publishing'],
    ['file:///etc/passwd', 'inert in this tree today, and not worth publishing'],
    ['blob:https://gitlab.example.com/1234', 'inert in this tree today, and not worth publishing'],
    ['//evil.example.com/', 'a scheme-relative URL is not an http(s) URL'],
    ['', 'the empty string was already the value an absent URL takes'],
  ])('coerces %j to an empty string — %s', (poisoned) => {
    expect(coerced(poisoned)).toBe('');
  });

  it.each([
    'https://gitlab.example.com/open-group/open-project/-/issues/1',
    'http://gitlab.example.com/open-group/open-project/-/issues/1',
    'HTTPS://gitlab.example.com/open-group/open-project/-/issues/1',
    'https://gitlab.example.com/open-group/open-project/-/issues/1?a=b#c',
  ])('passes %j through unchanged', (url) => {
    expect(coerced(url)).toBe(url);
  });

  it('is idempotent, because the network graph publishes values another processor already coerced', () => {
    for (const value of ['https://gitlab.example.com/x', 'javascript:alert(origin)', '']) {
      expect(coerced(coerced(value))).toBe(coerced(value));
    }
  });

  it('rejects an address longer than any GitLab links a record at', () => {
    expect(httpUrlSchema.safeParse(`https://gitlab.example.com/${'x'.repeat(2048)}`).success).toBe(false);
  });

  it('rejects a non-string rather than coercing it', () => {
    expect(httpUrlSchema.safeParse(null).success).toBe(false);
    expect(httpUrlSchema.safeParse(undefined).success).toBe(false);
  });
});

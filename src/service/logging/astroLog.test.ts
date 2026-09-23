import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writtenLines } from '../testing/stdout';
import astroLog from './astroLog';

let written: Record<string, unknown>[] = [];

beforeEach(() => {
  written = writtenLines();
});

afterEach(() => vi.restoreAllMocks());

const said = (level: 'debug' | 'info' | 'warn' | 'error', message: string): Record<string, unknown> => {
  astroLog().write({ label: 'adapter', level, message, newLine: true });

  expect(written).toHaveLength(1);

  return written[0];
};

describe("Astro's own lines", () => {
  it('are the same one line of JSON as the rest of the service, under the severity Astro gave them', () => {
    expect(said('info', 'Server listening on http://0.0.0.0:4321')).toMatchObject({
      severity: 'INFO',
      message: 'Server listening on http://0.0.0.0:4321',
      correlation_id: expect.any(String),
    });
    written.length = 0;
    expect(said('warn', 'Something Astro warns of')).toMatchObject({ severity: 'WARNING' });
  });

  it('lose the colours a terminal would have drawn', () => {
    expect(said('error', '\u001b[31mCould not render\u001b[39m').message).toBe('Could not render');
  });

  it.each([
    ['a path it could not render', 'Could not render /dmeister93/2025?to=%2Fsomebody-else'],
    [
      'an address it was rendering when a promise went unhandled',
      'Unhandled rejection while rendering https://rebased.example.com/dmeister93/2025?a=1\nError: boom\n    at x',
    ],
  ])('name no subject and no query string in %s', (_case, message) => {
    expect(JSON.stringify(said('error', message))).not.toMatch(/dmeister93|somebody-else|\?/);
  });

  it('keep the stack they carry, an operator having nothing else to go on', () => {
    const { message } = said('error', 'Could not render /a/b\nError: boom\n    at render (file:///app/entry.mjs:1:2)');

    expect(message).toContain('at render (file:///app/entry.mjs:1:2)');
  });
});

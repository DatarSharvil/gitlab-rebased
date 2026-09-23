import { describe, expect, it } from 'vitest';
import { failureOf, serviceLog } from './serviceLog';

const AT = new Date('2026-09-23T12:34:56.789Z');

const capturing = () => {
  const lines: string[] = [];
  const log = serviceLog(
    (line) => void lines.push(line),
    () => AT,
  );

  return { log, lines, read: () => lines.map((line) => JSON.parse(line) as Record<string, unknown>) };
};

describe('the service log', () => {
  it('writes an event as one line of JSON, its fixed message, the severity Cloud Logging reads and the id it joins on', () => {
    const { log, lines, read } = capturing();

    log.write('Service stopping', { signal: 'SIGTERM' });
    log.write('Instance stopped answering', { reason: 'timeout' });
    log.write('Store stopped answering', { error_type: 'Error', error_message: 'No store at localhost:5432' });

    expect(lines).toHaveLength(3);
    expect(read().map(({ severity }) => severity)).toEqual(['INFO', 'WARNING', 'ERROR']);
    expect(read()[0]).toEqual({
      time: '2026-09-23T12:34:56.789Z',
      severity: 'INFO',
      message: 'Service stopping',
      signal: 'SIGTERM',
      correlation_id: expect.any(String),
    });
  });

  it('writes an event whose severity follows how it ended at the severity it ended with', () => {
    const { log, read } = capturing();
    const cost = { run_id: 'a-run', sets: 3, requests: 40, elapsed_s: 1.5 };

    log.write('Gather ended', { ...cost, outcome: 'stored' });
    log.write('Gather ended', { ...cost, outcome: 'stopped', failed_in: 'issues' });

    expect(read().map(({ severity }) => severity)).toEqual(['INFO', 'ERROR']);
  });

  it('keeps a field that spans lines to one line of output', () => {
    const { log, lines } = capturing();

    log.write('The command stopped', { error_type: 'Error', error_message: 'first\nsecond' });

    expect(lines).toHaveLength(1);
    expect(JSON.parse(lines[0]).error_message).toBe('first\nsecond');
  });

  it('reads a failure as its type and its whole cause chain', () => {
    const cause = new TypeError('Failed to process issues', { cause: new Error('503 Request timed out') });

    expect(failureOf(cause)).toEqual({
      error_type: 'TypeError',
      error_message: 'Failed to process issues\n  caused by: 503 Request timed out',
    });
    expect(failureOf('a string thrown')).toEqual({ error_type: 'string', error_message: 'a string thrown' });
  });

  it('reads a failure without the path or query of an address it names, either of which can spell a username', () => {
    const cause = new Error('GitLab answered 404 at https://gitlab.example.com/dmeister93?to=%2Fsomebody-else');

    expect(failureOf(cause).error_message).toBe('GitLab answered 404 at https://gitlab.example.com');
  });

  it('writes nothing it has not been handed an event from the catalogue for', () => {
    const { log } = capturing();

    // @ts-expect-error: no such event in the catalogue.
    log.write('Answering', {});
    // @ts-expect-error: the event declares no such field.
    log.write('Service stopping', { signal: 'SIGTERM', username: 'dmeister93' });
    // @ts-expect-error: nor a field that would stand in for the line's own.
    log.write('Service stopping', { signal: 'SIGTERM', severity: 'DEBUG' });
    // @ts-expect-error: a field it declares, left out.
    log.write('Report refused', {});

    const handed = { signal: 'SIGTERM' as const, username: 'dmeister93' };
    // @ts-expect-error: nor one carried in on an object built elsewhere.
    log.write('Service stopping', handed);
  });
});

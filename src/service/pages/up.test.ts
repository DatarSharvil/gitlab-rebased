import { describe, expect, it, vi } from 'vitest';

const yearsFor = vi.hoisted(() => vi.fn());

vi.mock('../serving/reports', () => ({ yearsFor }));

const { GET } = await import('./up');

const asked = async (): Promise<Response> => (await GET({} as never)) as Response;

describe('the health check a probe reads', () => {
  it('opens the store rather than answering out of nothing', async () => {
    yearsFor.mockResolvedValueOnce([]);
    await asked();

    expect(yearsFor).toHaveBeenCalled();
  });

  it('answers 200 where the store answered', async () => {
    yearsFor.mockResolvedValueOnce([]);

    expect((await asked()).status).toBe(200);
  });

  it('answers 503 where it could not reach one, so a probe fails rather than passing blind', async () => {
    yearsFor.mockRejectedValueOnce(new Error('no store'));

    expect((await asked()).status).toBe(503);
  });

  it.each([
    ['answered', () => yearsFor.mockResolvedValueOnce([])],
    ['did not', () => yearsFor.mockRejectedValueOnce(new Error('no store'))],
  ])('is kept in no cache where the store %s, a kept answer telling a probe nothing', async (_case, set) => {
    set();

    expect((await asked()).headers.get('cache-control')).toBe('no-store');
  });
});

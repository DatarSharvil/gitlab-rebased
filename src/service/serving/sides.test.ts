import { describe, expect, it } from 'vitest';
import { CORPUS_YEAR, publicCorpus } from '~/cli/published_data_double';
import { SESSION } from '../session/jar';
import { aStore } from '../testing/memoryStore';
import { GATHERED } from '../testing/storeDouble';
import { composed, type Mode } from './sides';

const NOW = new Date(`${CORPUS_YEAR}-06-01T00:00:00Z`);

const { id: subjectId, username } = publicCorpus.user_info;
const year = String(CORPUS_YEAR);

const ADDRESS = `https://rebased.example.com/${username}/${year}`;

const MODES: readonly Mode[] = ['off'];

describe.each(MODES)('the service, with the private side and the browser gather %s', (mode) => {
  const store = aStore({ subjectId, username, year, provenance: GATHERED, report: publicCorpus });
  const sides = composed(mode, store);
  const readingBy = async (headers: HeadersInit = {}) =>
    (await sides.reading.reportAt({ subject: username, year }, new Request(ADDRESS, { headers }), NOW))?.report;

  it('serves a stranger and the subject, signed in, the stored report', async () => {
    const session = await store.open(
      { accessToken: 'the-subjects-token', expiresAt: NOW.getTime() + 60_000 },
      NOW.getTime(),
    );

    expect(await readingBy()).toEqual(publicCorpus);
    expect(await readingBy({ cookie: `${SESSION}=${session}` })).toEqual(publicCorpus);
  });

  it('offers no gather and accepts no sent report', async () => {
    expect(sides.sending.offersAGather).toBe(false);
    expect((await sides.sending.accept(new Request(ADDRESS, { method: 'POST' }))).status).toBe(404);
  });
});

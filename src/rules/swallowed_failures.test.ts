import { describe, expect, it } from 'vitest';
import { sourcesOf, tally } from './tree';

const THE_CATALOGUE = 'src/service/logging/events.ts';

const DOUBLES = 'src/service/testing/';

const IN_THE_TAB = "Runs in the viewer's tab, which shows them the failure and holds no service log";

const FAILING_TO_AN_ANSWER: Record<string, { readonly handlers: number; readonly why: string }> = {
  'src/service/authorised/AuthorisingViewer.vue': { handlers: 1, why: IN_THE_TAB },
  'src/service/authorising/authorisation.ts': {
    handlers: 3,
    why: "'/' for an address that is not one, a refusal named without GitLab's detail, a revocation nobody waits on",
  },
  'src/service/authorising/browser.ts': { handlers: 1, why: 'An unreadable tab entry is an absent one' },
  'src/service/authorising/registration.ts': {
    handlers: 1,
    why: 'Sign-in is withheld, and `Service started` says why',
  },
  'src/service/authorising/session.ts': {
    handlers: 3,
    why: `${IN_THE_TAB}; an unreadable answer is thrown just after, and an unreachable service is not known`,
  },
  'src/service/authorising/useViewer.ts': { handlers: 1, why: IN_THE_TAB },
  'src/service/bugRun/scoring.ts': { handlers: 1, why: 'An unreadable body is answered 400' },
  'src/service/compressing/compressing.ts': {
    handlers: 1,
    why: 'A body zlib could not encode is cut off, as one whose reader went away',
  },
  'src/service/gather/GatherCard.vue': { handlers: 2, why: IN_THE_TAB },
  'src/service/gather/gathering.ts': { handlers: 1, why: `${IN_THE_TAB}; the run keeps why it stopped` },
  'src/service/gather/sending.ts': {
    handlers: 2,
    why: `${IN_THE_TAB}; an unreadable answer is thrown just after, and a gather told of is a count nobody waits on`,
  },
  'src/service/gather/shelf.ts': { handlers: 1, why: `${IN_THE_TAB}; rejects the opening, under the name \`refuse\`` },
  'src/service/gathered/telling.ts': { handlers: 1, why: 'An unreadable body is answered 400' },
  'src/service/index/GatherAYear.vue': { handlers: 1, why: `${IN_THE_TAB}, and offers to ask again` },
  'src/service/index/YearsYouHold.vue': { handlers: 1, why: `${IN_THE_TAB}, and offers to take it down again` },
  'src/service/operator/teamBatch.ts': {
    handlers: 2,
    why: 'A team.yml that does not answer or arrives cut short is unread, which the page says and `Team batch refused` writes',
  },
  'src/service/publish/accepting.ts': {
    handlers: 2,
    why: 'An unreadable body, or an instance that did not answer for a report, is a refusal, and `Report refused` says so',
  },
  'src/service/running/asking.ts': { handlers: 1, why: 'An unreadable body is answered 400' },
  'src/service/running/gathering.ts': {
    handlers: 1,
    why: 'The run keeps why it stopped, and `Gather ended` says it did',
  },
  'src/service/season/reporting.ts': {
    handlers: 2,
    why: 'A fork site that does not answer is not counted, and a last post it cannot read leaves no Δ week',
  },
  'src/service/serving/bugRunBoard.ts': {
    handlers: 1,
    why: "Runs in the viewer's tab, and a round the board missed loses only its place on it",
  },
  'src/service/serving/serviceAccount.ts': {
    handlers: 3,
    why: 'The account is withheld, and `Service started` says why; an unreadable rotation is thrown just after',
  },
  'src/service/serving/store.ts': {
    handlers: 2,
    why: 'A host named in words where the address is unreadable; a rollback after a failure that is rethrown',
  },
  'src/service/serving/viewing.ts': { handlers: 1, why: 'An address that is not one names no instance' },
  'src/service/serving/yourYears.ts': {
    handlers: 3,
    why: `${IN_THE_TAB}; nothing readable is no years held, and an unreadable refusal names the status`,
  },
  'src/service/session/sealing.ts': {
    handlers: 1,
    why: 'A token that does not open under this key, as after rotating it, is no session',
  },
  'src/service/stats/tallying.ts': { handlers: 1, why: 'An unreadable body is answered 400' },
  'src/service/years/takingDown.ts': { handlers: 1, why: 'An unreadable body is answered 400' },
};

const OPENINGS: readonly [RegExp, '{' | '(' | '='][] = [
  [/\bcatch\s*(?:\([^)]*\))?\s*\{/g, '{'],
  [/\.catch\s*\(/g, '('],
  [/\.on\(\s*'error'\s*,/g, '('],
  [/\.onerror\s*=/g, '='],
];

const CLOSING = { '{': '}', '(': ')' } as const;

const ANSWERED = /\bthrow\b|\breject\s*\(|\blog\.write\s*\(|\.failed\s*\(|\bfail\b/;

const balanced = (source: string, start: number, opened: '{' | '('): string => {
  let depth = 0;

  for (let end = start; end < source.length; end++) {
    if (source[end] === opened) depth += 1;
    if (source[end] === CLOSING[opened] && --depth === 0) return source.slice(start, end + 1);
  }
  return source.slice(start);
};

const handlersIn = (source: string): string[] =>
  OPENINGS.flatMap(([opening, opened]) =>
    [...source.matchAll(opening)].map(({ index, 0: matched }) => {
      if (opened === '=') return source.slice(index + matched.length).split('\n')[0];
      return balanced(source, index + matched.indexOf(opened), opened);
    }),
  );

const COMMENT = /\/\/.*$|\/\*[\s\S]*?\*\//gm;

const swallowing = (source: string): number =>
  handlersIn(source).filter((body) => !ANSWERED.test(body.replace(COMMENT, ''))).length;

describe('a failure the service handles', () => {
  it('is rethrown or written as an event, or is one of the handlers that fail to an answer by design', () => {
    const found = tally(
      sourcesOf('service').filter(({ name }) => !name.startsWith(DOUBLES)),
      ({ source }) => swallowing(source),
    );
    const tallied = Object.fromEntries(
      Object.entries(FAILING_TO_AN_ANSWER).map(([name, { handlers }]) => [name, handlers]),
    );

    expect(
      found,
      `A handler here neither rethrows nor writes an event, so a failure an operator needs to see writes nothing. Rethrow it, or write the event it is from ${THE_CATALOGUE} where it is handled. Where it fails to an answer by design, count it in FAILING_TO_AN_ANSWER in this file, with why that answer is the whole of it.`,
    ).toEqual(tallied);
  });

  it.each([
    ['a catch that answers something else', 'try { a(); } catch { return undefined; }', 1],
    ['a catch whose comment alone says throw', 'try { a(); } catch {\n  // No need to throw.\n  return b;\n}', 1],
    ['a catch that rethrows', 'try { a(); } catch (cause) { throw new Error("b", { cause }); }', 0],
    ['a catch that writes an event', "try { a(); } catch (cause) { log.write('Request failed', f(cause)); }", 0],
    ['a catch that feeds a health', 'try { a(); } catch (cause) { health.failed(cause); return b; }', 0],
    ['a promise that drops it', 'await a().catch(() => undefined);', 1],
    ['a promise handed to the scripts’ way out', 'await a().catch(fail);', 0],
    ['a promise that passes it on', 'a().catch((cause) => { n ??= 1; throw cause; })', 0],
    ['an emitter that drops it', "pool.on('error', () => undefined);", 1],
    ['a request that rejects with it', 'request.onerror = () => reject(failing(request.error));', 0],
    ['a request that drops it', 'request.onerror = () => undefined;', 1],
  ])('finds %s', (_case, source, expected) => {
    expect(swallowing(source)).toBe(expected);
  });
});

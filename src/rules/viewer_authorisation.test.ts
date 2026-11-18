import { describe, expect, it } from 'vitest';
import { filesImportedBy, type SourceFile, sourcesOf } from './tree';

const SERVICE = 'src/service';

/** The one module that reaches the tab. */
const BROWSER = `${SERVICE}/authorising/browser.ts`;

/** The one module that asks an instance for an authorisation. */
const AUTHORISATION = `${SERVICE}/authorising/authorisation.ts`;

const GATHERING = `${SERVICE}/gather/gathering.ts`;

const PUBLISH_CHECK = `${SERVICE}/publish/checking.ts`;

/** The page an instance sends a browser back to. */
const RETURNED_TO = `${SERVICE}/authorised/AuthorisingViewer.vue`;

const SESSION_CLIENT = `${SERVICE}/authorising/session.ts`;

/** Being signed in, for whatever renders it: the one thing that signs a viewer in or out. */
const SIGNED_IN = `${SERVICE}/authorising/useViewer.ts`;

/** The one module that reads what the deployment registered, off an environment only a server has. */
const REGISTRATION = `${SERVICE}/authorising/registration.ts`;

/** The other module a server alone runs: the connection it is told to open is one a server has. */
const STORE = `${SERVICE}/serving/store.ts`;

const JAR = `${SERVICE}/session/jar.ts`;

const SIGNING = `${SERVICE}/session/signing.ts`;

const RUN_QUEUE = `${SERVICE}/running/queue.ts`;

const SERVICE_ACCOUNT = `${SERVICE}/serving/serviceAccount.ts`;

const MODE = `${SERVICE}/serving/mode.ts`;

const SERVER_START = `${SERVICE}/running/serve.ts`;

const SEALING = `${SERVICE}/session/sealing.ts`;

/** Reads the bearer header a request to `/stats` carries, and sends none. */
const STATS = `${SERVICE}/stats/tallying.ts`;

/** Sends the stats token and a Google token, under Google's names for one, and holds no viewer's. */
const SEASON_REPORT = `${SERVICE}/season/reporting.ts`;

const SEASON_COMMAND = `${SERVICE}/running/report.ts`;

/** Runs before every route, on the server alone. */
const MIDDLEWARE = `${SERVICE}/middleware.ts`;

/** Reached by Astro's logger entrypoint alone, which the server bundles and no page ships. */
const LIFECYCLE = `${SERVICE}/logging/lifecycle.ts`;

const GATE = `${SERVICE}/operator/gate.ts`;
const OPERATORS = `${SERVICE}/operator/operators.ts`;

const METRICS = `${SERVICE}/metrics/exposing.ts`;
const MEASUREMENT = `${SERVICE}/measuring/measurement.ts`;

const SHELF = `${SERVICE}/gather/shelf.ts`;

/** The server's side of the same question: who holds a session, as the instance answers. */
const VIEWING = `${SERVICE}/serving/viewing.ts`;

const A_DOUBLE = `${SERVICE}/testing/authorisationDouble.ts`;

const STORE_CONTRACT = `${SERVICE}/testing/storeContract.ts`;

/** Somewhere a browser keeps something past the browser that put it there. */
const OUTLIVES_THE_BROWSER = /\b(?:localStorage|indexedDB)\b/;

/** A cookie as a script on a page or a route's helper reaches it, rather than as a header. */
const REACHES_A_COOKIE = /\bdocument\s*\.\s*cookie\b|\bAstro\s*\.\s*cookies?\b/;

/** A cookie as a server reaches it, which is the header the browser sent it in. */
const READS_A_SENT_COOKIE = /\bheaders\s*\.\s*get\s*\(\s*['"]cookie['"]/i;

/** The tab's own, where a request in flight and what the tab gathers with are kept. */
const THE_TAB = /\bsessionStorage\b/;

/** What an authorisation renewed with nobody present would need, on either side of the exchange. */
const RENEWABLE = /\b(?:refresh_token|offline_access|access_type)\b/;

/** The credential itself, under the name the service gives it and the one the instance does. */
const THE_TOKEN = /\b(?:accessToken|access_token)\b/;

/** A request carrying one. Doorkeeper reads a bearer header alone, so this is every such request. */
const BEARER = /\bBearer\b/;

/** Each scope asked for, spelled out rather than named. */
const THE_SIGN_IN_SCOPE = /\bread_user\b/;
const THE_GATHER_SCOPE = /\bread_api\b/;

const OPENS_A_SESSION = /\bopenSession\s*\(|\bsessions\s*\.\s*open\s*\(/;
const TAKES_A_SIGN_IN_GRANT = /\bopenSession = async \(\s*\w+: SignInGrant\b/;

/** An environment, which a server has and a browser does not. */
const READS_THE_ENVIRONMENT = /\bprocess\s*\.\s*env\b/;

const takesTheRegistration = (file: Pick<SourceFile, 'name' | 'source'>): boolean =>
  filesImportedBy(file).includes(REGISTRATION);

/** A route: a page or an endpoint. Both run on the server alone; everything else here is an island. */
const isRoute = (name: string): boolean => sourcesOf('routes').some((route) => route.name === name);

/** Who an authorisation belongs to, and the only thing that can answer it. */
const A_PERSON = /\b(?:Viewer|username)\b/;
const ASKS_THE_INSTANCE = /\bwhoHolds\s*\(/;

/** Signing out, which is three things: the tab forgets it, the service ends the session, and the
 * instance stops answering for it. */
const FORGETS_IT = /\breleaseAuthorisation\s*\(/;
const ENDS_IT = /\bendSession\s*\(/;
const ENDS_A_SESSION = /\bsessions\s*\.\s*end\s*\(/;
const GIVES_IT_BACK = /\brevokeAuthorisation\s*\(/;

const THE_VERIFIER = /\b(?:code_)?verifier\b/;

const serviceSources = (): readonly SourceFile[] =>
  sourcesOf('browser').filter(({ name }) => name.startsWith(`${SERVICE}/`));

const sourceOf = (name: string): string => {
  const found = serviceSources().find((file) => file.name === name);

  if (found === undefined) throw new Error(`${name} is not in the service: what this rules on has moved`);
  return found.source;
};

/** Which files in the service name something, the ones a rule exempts left out. */
const naming = (pattern: RegExp, allowed: readonly string[] = []): string[] =>
  serviceSources()
    .filter(({ name, source }) => !allowed.includes(name) && pattern.test(source))
    .map(({ name }) => name)
    .sort();

describe('the authorisation a viewer gives the service', () => {
  it('outlives no browser: nothing here keeps it in storage a closed one comes back to', () => {
    expect(naming(OUTLIVES_THE_BROWSER, [SHELF])).toEqual([]);
  });

  it('travels in no cookie a script can reach, the one it is referred to by being written by the server', () => {
    expect(serviceSources().length).toBeGreaterThan(10);
    expect(naming(REACHES_A_COOKIE)).toEqual([]);
    expect(naming(READS_A_SENT_COOKIE)).toEqual([GATE, JAR].sort());
    expect(
      naming(THE_TAB),
      `Only ${BROWSER} reaches the tab, which holds the gather grant: take the tab from browser() instead.`,
    ).toEqual([BROWSER]);
  });

  it('names a session and never whose it is, the browser having no standing to assert that', () => {
    expect(sourceOf(BROWSER)).not.toMatch(A_PERSON);
    expect(sourceOf(JAR)).not.toMatch(A_PERSON);
    expect(naming(ASKS_THE_INSTANCE)).toEqual([VIEWING]);
  });

  it('is proved by a verifier that never leaves the tab that made it', () => {
    expect(naming(THE_VERIFIER)).toEqual([AUTHORISATION]);
    expect(sourceOf(AUTHORISATION)).not.toMatch(/\bSESSION_PATH\b|['"]\/session['"]/);
  });

  it('cannot be renewed, nothing here asking for offline access or keeping what would renew one', () => {
    expect(naming(RENEWABLE, [A_DOUBLE])).toEqual([]);
  });

  it('is given back to the instance by whatever signs a viewer out, the gather grant with it', () => {
    const forgetting = naming(FORGETS_IT, [BROWSER]).filter((name) => !ENDS_IT.test(sourceOf(name)));
    const ending = naming(ENDS_A_SESSION).filter((name) => !GIVES_IT_BACK.test(sourceOf(name)));
    const keeping = naming(ENDS_IT).filter((name) => !FORGETS_IT.test(sourceOf(name)) || !GIVES_IT_BACK.test(sourceOf(name))); // biome-ignore format: one filter a line

    expect(forgetting, 'a tab forgetting it leaves the session open: end it through endSession too.').toEqual([]);
    expect(ending, 'a session ended and not revoked is a token the instance still answers for.').toEqual([]);
    expect(keeping, 'a sign-out leaving the gather grant in the tab: releaseAuthorisation and revokeAuthorisation it.').toEqual([]); // biome-ignore format: one assertion a line
    expect(naming(ENDS_IT)).toEqual([SIGNED_IN]);
    expect(naming(ENDS_A_SESSION)).toEqual([SIGNING]);
  });

  it('is held by the four modules that answer for it, and named in no template a page publishes', () => {
    expect(naming(THE_TOKEN, [A_DOUBLE, STORE_CONTRACT, SEASON_REPORT])).toEqual(
      [AUTHORISATION, GATHERING, STORE, VIEWING].sort(),
    );
  });

  it('is sent as a bearer token by the one module that builds a request to an instance, the stats route reading another', () => {
    expect(naming(BEARER, [A_DOUBLE, SEASON_REPORT])).toEqual([AUTHORISATION, STATS]);
  });

  it('is for two grants, each named once, and spelled out in no template', () => {
    expect(naming(THE_SIGN_IN_SCOPE, [A_DOUBLE])).toEqual([AUTHORISATION]);
    expect(naming(THE_GATHER_SCOPE, [A_DOUBLE])).toEqual([AUTHORISATION]);
  });

  it('opens a session with a sign-in grant alone, which a gather grant is not', () => {
    expect(naming(OPENS_A_SESSION)).toEqual([RETURNED_TO, SIGNING].sort());
    expect(
      sourceOf(SESSION_CLIENT),
      'openSession takes a SignInGrant, which completeAuthorisation hands back for a sign-in alone.',
    ).toMatch(TAKES_A_SIGN_IN_GRANT);
  });

  it('is read off an environment by the modules only a server runs, and taken by a route not an island', () => {
    expect(
      naming(READS_THE_ENVIRONMENT),
      'A module reads the environment and is not listed here. One only a server runs is added to the list; one a browser loads is handed the value by its route.',
    ).toEqual(
      [
        GATE,
        MEASUREMENT,
        METRICS,
        OPERATORS,
        PUBLISH_CHECK,
        REGISTRATION,
        SERVICE_ACCOUNT,
        MODE,
        STORE,
        RUN_QUEUE,
        SERVER_START,
        SEALING,
        STATS,
        SEASON_COMMAND,
      ].sort(),
    );
    expect(
      serviceSources()
        .filter((file) => takesTheRegistration(file) && !isRoute(file.name))
        .map(({ name }) => name)
        .filter((name) => ![LIFECYCLE, MIDDLEWARE, OPERATORS, SERVICE_ACCOUNT, MODE].includes(name)),
      'an island taking the registration reads a server\u2019s environment in a browser: let a route hand it what it needs.',
    ).toEqual([]);
  });

  it.each([
    ['storage a closed browser comes back to', OUTLIVES_THE_BROWSER, "localStorage.setItem('viewer', held);", true],
    ['a database of one', OUTLIVES_THE_BROWSER, 'const open = indexedDB.open("rebased");', true],
    ['not the cookie, which the browser drops when it expires', OUTLIVES_THE_BROWSER, 'document.cookie = held;', false],
    ['a cookie read or written in a browser', REACHES_A_COOKIE, 'document.cookie = held;', true],
    ['one reached by a route', REACHES_A_COOKIE, "Astro.cookies.get('rebased_session');", true],
    ['not the name of one', REACHES_A_COOKIE, "export const SESSION = 'rebased_session';", false],
    ['the header a request carried them in', READS_A_SENT_COOKIE, "headers.get('cookie') ?? undefined", true],
    ['one read off a request', READS_A_SENT_COOKIE, "Astro.request.headers.get('Cookie')", true],
    ['not another header', READS_A_SENT_COOKIE, "headers.get('authorization')", false],
    ['the tab’s own', THE_TAB, 'tab: sessionStorage,', true],
    ['a mention of it in prose, which counts as one', THE_TAB, '// Held in sessionStorage.', true],
    ['not something else of nearly that name', THE_TAB, 'const held = sessionStorageOf(tab);', false],
    ['a refresh token read out of an answer', RENEWABLE, 'const renew = answer.refresh_token;', true],
    ['offline access asked for', RENEWABLE, "scope: SIGN_IN_SCOPE + ' offline_access',", true],
    ['the other way of asking', RENEWABLE, "access_type: 'offline',", true],
    ['the token under the name the service gives it', THE_TOKEN, 'accessToken: token.access_token,', true],
    ['not the authorisation that carries it', THE_TOKEN, 'const held = authorisationIn(jar);', false],
    ['a bearer header', BEARER, "headers: { Authorization: 'Bearer ' + token.access_token },", true],
    ['the sign-in scope spelled out', THE_SIGN_IN_SCOPE, "export const SIGN_IN_SCOPE = 'read_user';", true],
    ['the gather scope spelled out', THE_GATHER_SCOPE, "export const GATHER_SCOPE = 'read_api';", true],
    ['not the constant that names it', THE_GATHER_SCOPE, '<code>{{ GATHER_SCOPE }}</code>', false],
    ['a session opened by a page', OPENS_A_SESSION, 'await openSession(signInGrant);', true],
    ['one opened by the server', OPENS_A_SESSION, 'await sessions.open({ ...presented, expiresAt });', true],
    ['not the module that asks for it', OPENS_A_SESSION, 'export const openSession = async (', false],
    ['a person named', A_PERSON, 'username: who.username,', true],
    ['the type of one', A_PERSON, 'const viewer = ref<Viewer>();', true],
    ['not what they authorised', A_PERSON, 'const read = authorisationSchema.safeParse(cookieIn(jar));', false],
    ['the instance asked who it is', ASKS_THE_INSTANCE, 'viewer.value = await whoHolds(application, held);', true],
    ['not the module that answers it', ASKS_THE_INSTANCE, 'export const whoHolds = async (', false],
    ['an authorisation forgotten', FORGETS_IT, 'releaseAuthorisation(browser().tab);', true],
    ['a session ended by a page', ENDS_IT, 'await endSession();', true],
    ['not the module that asks for it', ENDS_IT, 'export const endSession = async (', false],
    ['a session ended by the server', ENDS_A_SESSION, 'await sessions.end(reference);', true],
    ['not a session opened', ENDS_A_SESSION, 'await sessions.open(authorisation);', false],
    ['one given back', GIVES_IT_BACK, 'await revokeAuthorisation(application, held);', true],
    ['the verifier kept', THE_VERIFIER, 'const pending = { verifier: secret(), state: secret() };', true],
    ['the verifier sent', THE_VERIFIER, 'code_verifier: pending.data.verifier,', true],
    ['not a word containing it', THE_VERIFIER, 'const verifiers = [];', false],
    ['an environment read', READS_THE_ENVIRONMENT, 'env: Record<string, string | undefined> = process.env', true],
    ['not a variable named in prose', READS_THE_ENVIRONMENT, '// REBASED_INSTANCE_URL is not a process.', false],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });

  it.each([
    ['the registration taken by a route', 'src/service/pages/authorised.astro', "import { applicationOffered } from '../authorising/registration';", true], // biome-ignore format: one case a line
    ['not its types alone, which the compiler erases', 'src/service/gather/a.ts', "import type { Registration } from '~/service/authorising/registration';", false], // biome-ignore format: one case a line
  ])('finds %s', (_case, name, source, expected) => {
    expect(takesTheRegistration({ name, source })).toBe(expected);
  });
});

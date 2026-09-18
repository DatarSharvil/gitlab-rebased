import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

const SERVICE = 'src/service';

/** The one module that reaches either place a browser keeps something. */
const BROWSER = `${SERVICE}/authorising/browser.ts`;

/** The one module that asks an instance for an authorisation, and the only other holding a token. */
const AUTHORISATION = `${SERVICE}/authorising/authorisation.ts`;

const GATHERING = `${SERVICE}/gather/gathering.ts`;

/** Being signed in, for whatever renders it: the one thing that signs a viewer in or out. */
const SIGNED_IN = `${SERVICE}/authorising/useViewer.ts`;

/** The one module that reads what the deployment registered, off an environment only a server has. */
const REGISTRATION = `${SERVICE}/authorising/registration.ts`;

/** The other module a server alone runs: the database it is told to open is a path a server has. */
const STORE = `${SERVICE}/serving/store.ts`;

const SERVER_GATHER = `${SERVICE}/running/gather.ts`;

/** What finishes the dance, and so needs to know whose report to send them on to. */
const CALLBACK = `${SERVICE}/authorised/AuthorisingViewer.vue`;

const SHELF = `${SERVICE}/gather/shelf.ts`;

/** The server's side of the same question: who is looking, before there is a page to look at. */
const VIEWING = `${SERVICE}/serving/viewing.ts`;

const A_DOUBLE = `${SERVICE}/testing/authorisationDouble.ts`;

/** Somewhere a browser keeps something past the browser that put it there. */
const OUTLIVES_THE_BROWSER = /\b(?:localStorage|indexedDB)\b/;

/** The cookie the authorisation travels in, as a browser reaches it. */
const REACHES_A_COOKIE = /\bdocument\s*\.\s*cookie\b|\bAstro\s*\.\s*cookies?\b/;

/** The same cookie as a server reaches it, which is the header the browser sent it in. */
const READS_A_SENT_COOKIE = /\bheaders\s*\.\s*get\s*\(\s*['"]cookie['"]/i;

/** The tab's own, where a request in flight is kept and nothing is sent from. */
const THE_TAB = /\bsessionStorage\b/;

/** What an authorisation renewed with nobody present would need, on either side of the exchange. */
const RENEWABLE = /\b(?:refresh_token|offline_access|access_type)\b/;

/** The credential itself, under the name the service gives it and the one the instance does. */
const THE_TOKEN = /\b(?:accessToken|access_token)\b/;

/** A request carrying one. Doorkeeper reads a bearer header alone, so this is every such request. */
const BEARER = /\bBearer\b/;

/** The scope asked for, spelled out rather than named. */
const THE_GRANT = /\bread_api\b/;

/** An environment, which a server has and a browser does not. */
const READS_THE_ENVIRONMENT = /\bprocess\s*\.\s*env\b/;

/** The registration taken by a file, whichever depth under `pages/` it is taken from. */
const TAKES_THE_REGISTRATION = /\b(?:from|import)\s*\(?\s*['"][^'"]*\bregistration['"]/;

/** A route: a page or an endpoint. Both run on the server alone; everything else here is an island. */
const isRoute = (name: string): boolean => name.startsWith(`${SERVICE}/pages/`);

/** Who an authorisation belongs to, and the only thing that can answer it. */
const A_PERSON = /\b(?:Viewer|username)\b/;
const ASKS_THE_INSTANCE = /\bwhoHolds\s*\(/;

/** Signing out, which is two things: the browser forgets it and the instance stops answering for it. */
const FORGETS_IT = /\breleaseAuthorisation\s*\(/;
const GIVES_IT_BACK = /\brevokeAuthorisation\s*\(/;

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

  it('is kept in one module, so there is one answer to what signed in means', () => {
    expect(naming(REACHES_A_COOKIE)).toEqual([BROWSER]);
    expect(naming(READS_A_SENT_COOKIE)).toEqual([VIEWING]);
    expect(naming(THE_TAB)).toEqual([BROWSER]);
  });

  it('says what may be read and never whose it is, the browser having no standing to assert that', () => {
    expect(sourceOf(BROWSER)).not.toMatch(A_PERSON);
    expect(naming(ASKS_THE_INSTANCE)).toEqual([CALLBACK, SIGNED_IN, VIEWING].sort());
  });

  it('cannot be renewed, nothing here asking for offline access or keeping what would renew one', () => {
    expect(naming(RENEWABLE, [A_DOUBLE])).toEqual([]);
  });

  it('is given back to the instance by whatever signs a viewer out, not merely forgotten', () => {
    const forgetting = naming(FORGETS_IT, [BROWSER]).filter((name) => !GIVES_IT_BACK.test(sourceOf(name)));

    expect(forgetting).toEqual([]);
  });

  it('is held by the three modules that answer for it, and named in no template a page publishes', () => {
    expect(naming(THE_TOKEN, [A_DOUBLE])).toEqual([AUTHORISATION, BROWSER, GATHERING].sort());
  });

  it('is sent as a bearer token by the one module that builds a request to an instance', () => {
    expect(naming(BEARER, [A_DOUBLE])).toEqual([AUTHORISATION]);
  });

  it('is for one grant, named once, and spelled out in no template', () => {
    expect(naming(THE_GRANT, [A_DOUBLE])).toEqual([AUTHORISATION]);
  });

  it('is read off an environment by the modules only a server runs, and taken by a route not an island', () => {
    expect(naming(READS_THE_ENVIRONMENT)).toEqual([REGISTRATION, STORE, SERVER_GATHER].sort());
    expect(naming(TAKES_THE_REGISTRATION, [REGISTRATION]).filter((name) => !isRoute(name))).toEqual([]);
  });

  it('was read off the service, the modules it is in and the templates it is not', () => {
    const read = serviceSources().map(({ name }) => name);

    expect(read).toEqual(
      expect.arrayContaining([BROWSER, AUTHORISATION, SIGNED_IN, REGISTRATION, STORE, CALLBACK, VIEWING, A_DOUBLE, SHELF, GATHERING, SERVER_GATHER]), // prettier-ignore
    );
    expect(read.filter((name) => name.endsWith('.vue')).length).toBeGreaterThan(1);
    expect(sourceOf(SHELF)).toMatch(OUTLIVES_THE_BROWSER);
    expect(naming(TAKES_THE_REGISTRATION, [REGISTRATION]).filter(isRoute)).not.toEqual([]);
    expect(naming(FORGETS_IT, [BROWSER])).not.toEqual([]);
    for (const pattern of [RENEWABLE, THE_TOKEN, THE_GRANT, A_PERSON]) {
      expect(sourceOf(A_DOUBLE)).toMatch(pattern);
    }
  });

  it.each([
    ['storage a closed browser comes back to', OUTLIVES_THE_BROWSER, "localStorage.setItem('viewer', held);", true],
    ['a database of one', OUTLIVES_THE_BROWSER, 'const open = indexedDB.open("rebased");', true],
    ['not the cookie, which the browser drops when it expires', OUTLIVES_THE_BROWSER, 'document.cookie = held;', false],
    ['a cookie read or written in a browser', REACHES_A_COOKIE, 'document.cookie = held;', true],
    ['one reached by a route', REACHES_A_COOKIE, "Astro.cookies.get('rebased_authorisation');", true],
    ['not the name of one', REACHES_A_COOKIE, "export const AUTHORISATION = 'rebased_authorisation';", false],
    ['the header a request carried them in', READS_A_SENT_COOKIE, "headers.get('cookie') ?? undefined", true],
    ['one read off a request', READS_A_SENT_COOKIE, "Astro.request.headers.get('Cookie')", true],
    ['not another header', READS_A_SENT_COOKIE, "headers.get('authorization')", false],
    ['the tab’s own', THE_TAB, 'tab: sessionStorage,', true],
    ['a mention of it in prose, which counts as one', THE_TAB, '// Held in sessionStorage.', true],
    ['not something else of nearly that name', THE_TAB, 'const held = sessionStorageOf(tab);', false],
    ['a refresh token read out of an answer', RENEWABLE, 'const renew = answer.refresh_token;', true],
    ['offline access asked for', RENEWABLE, "scope: GRANT + ' offline_access',", true],
    ['the other way of asking', RENEWABLE, "access_type: 'offline',", true],
    ['the token under the name the service gives it', THE_TOKEN, 'accessToken: token.access_token,', true],
    ['not the authorisation that carries it', THE_TOKEN, 'const held = authorisationIn(jar);', false],
    ['a bearer header', BEARER, "headers: { Authorization: 'Bearer ' + token.access_token },", true],
    ['the grant spelled out', THE_GRANT, "export const GRANT = 'read_api';", true],
    ['not the constant that names it', THE_GRANT, '<code>{{ GRANT }}</code>', false],
    ['a person named', A_PERSON, 'username: who.username,', true],
    ['the type of one', A_PERSON, 'const viewer = ref<Viewer>();', true],
    ['not what they authorised', A_PERSON, 'const read = authorisationSchema.safeParse(cookieIn(jar));', false],
    ['the instance asked who it is', ASKS_THE_INSTANCE, 'viewer.value = await whoHolds(application, held);', true],
    ['not the module that answers it', ASKS_THE_INSTANCE, 'export const whoHolds = async (', false],
    ['an authorisation forgotten', FORGETS_IT, 'releaseAuthorisation(browser().jar);', true],
    ['one given back', GIVES_IT_BACK, 'await revokeAuthorisation(application, held);', true],
    ['an environment read', READS_THE_ENVIRONMENT, 'env: Record<string, string | undefined> = process.env', true],
    ['not a variable named in prose', READS_THE_ENVIRONMENT, '// REBASED_INSTANCE_URL is not a process.', false],
    ['the registration taken by a route', TAKES_THE_REGISTRATION, "import { applicationOffered } from '../registration';", true], // prettier-ignore
    ['one taken from further down', TAKES_THE_REGISTRATION, "import { applicationOffered } from '../../../registration';", true], // prettier-ignore
    ['not the card, which takes no registration of its own', TAKES_THE_REGISTRATION, "import SignInCard from '../SignInCard.vue';", false], // prettier-ignore
    ['not a path named outside an import', TAKES_THE_REGISTRATION, "const where = './registration';", false],
  ])('finds %s', (_case, pattern, line, expected) => {
    expect(pattern.test(line)).toBe(expected);
  });
});

import { describe, expect, it } from 'vitest';
import { type SourceFile, sourcesOf } from './tree';

// A viewer authorises the service to read everything their account can see, and the service tells
// them it writes none of it down. That sentence is the kind a codebase stops being true about
// quietly: a token put somewhere that outlives the browser, a refresh token kept because the answer
// carried one, a scope widened in passing, a credential serialised into a page as an island's prop,
// a sign-out that forgets a token the instance still answers for.
//
// And one more, which is this slice's own shape. The authorisation travels in a cookie, because
// #179 has to choose which projection of a report to render before the page exists and a cookie is
// the only thing a browser sends on a plain navigation. A cookie is also the thing anyone with the
// console open can rewrite — so it carries what may be read and never whose it is, and the rules
// below are what keep those two apart.
//
// Like the rules beside them these count the sites that exist, so an addition fails here and gets
// ruled on in review.

const SERVICE = 'src/service';

/** The one module that reaches either place a browser keeps something. */
const BROWSER = `${SERVICE}/authorising/browser.ts`;

/** The one module that asks an instance for an authorisation, and the only other holding a token. */
const AUTHORISATION = `${SERVICE}/authorising/authorisation.ts`;

/**
 * What reads the API with an authorisation, which is the third module to hold a token and the
 * reason the service asks for one at all. Not beside the dance that obtained it: every island there
 * is on a page that gathers nothing, and the API client is most of what a gather weighs.
 */
const GATHERING = `${SERVICE}/gather/gathering.ts`;

/** Being signed in, for whatever renders it: the one thing that signs a viewer in or out. */
const SIGNED_IN = `${SERVICE}/authorising/useViewer.ts`;

/** The one module that reads what the deployment registered, off an environment only a server has. */
const REGISTRATION = `${SERVICE}/authorising/registration.ts`;

/** The other module a server alone runs: the database it is told to open is a path a server has. */
const STORE = `${SERVICE}/serving/store.ts`;

/**
 * The gather a server runs itself, which is a command rather than a module: no route reaches it, so
 * no bundle holds it, and the token it reads is an operator's rather than anything a viewer granted.
 */
const SERVER_GATHER = `${SERVICE}/running/gather.ts`;

/** What finishes the dance, and so needs to know whose report to send them on to. */
const CALLBACK = `${SERVICE}/authorised/AuthorisingViewer.vue`;

/**
 * Where a browser puts a gather down, and the one thing here meant to outlive a reload: a run takes
 * minutes, and the tab it runs in loses to being backgrounded. It keeps the records a run collected
 * and not what it read them with, which the rules below are what hold true of it.
 */
const SHELF = `${SERVICE}/gather/shelf.ts`;

/** The server's side of the same question: who is looking, before there is a page to look at. */
const VIEWING = `${SERVICE}/serving/viewing.ts`;

/**
 * A double answering the way an instance does, and so the one file here that spells what a real
 * answer carries: the refresh token nobody asked for, the scope, and whose account it is. It
 * doubles as the pin that each absence check below would have reported it, an exemption being how
 * one goes green forever.
 */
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
  // The cookie carries the lifetime the instance issued, so the browser drops it when it stops
  // being a credential. Nothing here may keep one anywhere a closed browser would still have it.
  //
  // The shelf is the one exemption, and it is a store of gathered records rather than of anything
  // a further one could be gathered with: what keeps it that is `THE_TOKEN` below, which counts
  // every module that names the credential and does not count this one.
  it('outlives no browser: nothing here keeps it in storage a closed one comes back to', () => {
    expect(naming(OUTLIVES_THE_BROWSER, [SHELF])).toEqual([]);
  });

  // Two readings of one cookie are two answers to who is looking, and the second of them decides
  // whether somebody's private aggregates are rendered.
  it('is kept in one module, so there is one answer to what signed in means', () => {
    expect(naming(REACHES_A_COOKIE)).toEqual([BROWSER]);
    expect(naming(READS_A_SENT_COOKIE)).toEqual([VIEWING]);
    expect(naming(THE_TAB)).toEqual([BROWSER]);
  });

  // The cookie is the thing anyone with the console open can rewrite, and the private aggregates of
  // a page's subject are rendered off who is looking. A cookie that said whose it was would be a
  // cookie that says whose private figures to serve, written by whoever asked for them.
  it('says what may be read and never whose it is, the browser having no standing to assert that', () => {
    expect(sourceOf(BROWSER)).not.toMatch(A_PERSON);
    expect(naming(ASKS_THE_INSTANCE)).toEqual([CALLBACK, SIGNED_IN, VIEWING].sort());
  });

  // GitLab answers the exchange with a refresh token whether or not one was asked for. Keeping it
  // is what would make an authorisation renewable with nobody present.
  it('cannot be renewed, nothing here asking for offline access or keeping what would renew one', () => {
    expect(naming(RENEWABLE, [A_DOUBLE])).toEqual([]);
  });

  // A token only dropped locally is one the instance answers for until its lifetime runs out,
  // which is two hours of a credential nobody meant to leave live.
  it('is given back to the instance by whatever signs a viewer out, not merely forgotten', () => {
    const forgetting = naming(FORGETS_IT, [BROWSER]).filter((name) => !GIVES_IT_BACK.test(sourceOf(name)));

    expect(forgetting).toEqual([]);
  });

  // Every `.vue` here is an island, and an island's props are serialised into the page. A template
  // naming the token is a credential in the HTML of a page served to whoever asked for it.
  it('is held by the three modules that answer for it, and named in no template a page publishes', () => {
    expect(naming(THE_TOKEN, [A_DOUBLE])).toEqual([AUTHORISATION, BROWSER, GATHERING].sort());
  });

  it('is sent as a bearer token by the one module that builds a request to an instance', () => {
    expect(naming(BEARER, [A_DOUBLE])).toEqual([AUTHORISATION]);
  });

  // Named once and nowhere else, so widening it is one line in a file with a reviewer on it — and
  // no screen can go on describing a scope the request stopped asking for. No screen describes it
  // at all today, which is what #206 has to decide it is content with.
  it('is for one grant, named once, and spelled out in no template', () => {
    expect(naming(THE_GRANT, [A_DOUBLE])).toEqual([AUTHORISATION]);
  });

  // Vite inlines what an island reads, so an island taking this module publishes whatever the
  // service happened to be built with — or binds `process` in a browser and finds nothing there.
  it('is read off an environment by the modules only a server runs, and taken by a route not an island', () => {
    expect(naming(READS_THE_ENVIRONMENT)).toEqual([REGISTRATION, STORE, SERVER_GATHER].sort());
    expect(naming(TAKES_THE_REGISTRATION, [REGISTRATION]).filter((name) => !isRoute(name))).toEqual([]);
  });

  // Every rule above is an absence check or a count over a scan, and each reads as met on a scan
  // that read nothing. This says what it read, and that what it read holds both sides of each.
  it('was read off the service, the modules it is in and the templates it is not', () => {
    const read = serviceSources().map(({ name }) => name);

    expect(read).toEqual(
      expect.arrayContaining([BROWSER, AUTHORISATION, SIGNED_IN, REGISTRATION, STORE, CALLBACK, VIEWING, A_DOUBLE, SHELF, GATHERING, SERVER_GATHER]), // prettier-ignore
    );
    expect(read.filter((name) => name.endsWith('.vue')).length).toBeGreaterThan(1);
    // The shelf is what says the exemption above is load-bearing rather than the rule going green
    // on a detector that stopped matching anything in the service at all.
    expect(sourceOf(SHELF)).toMatch(OUTLIVES_THE_BROWSER);
    expect(naming(TAKES_THE_REGISTRATION, [REGISTRATION]).filter(isRoute)).not.toEqual([]);
    expect(naming(FORGETS_IT, [BROWSER])).not.toEqual([]);
    // The double is the one file spelling what an instance really answers with, so it is what says
    // the exempting rules above would have reported a file that kept any of it.
    for (const pattern of [RENEWABLE, THE_TOKEN, THE_GRANT, A_PERSON]) {
      expect(sourceOf(A_DOUBLE)).toMatch(pattern);
    }
  });

  // The rules above pass on a detector that matches nothing. These are the spellings the service
  // is written in on both sides of each distinction, and the near misses each has to leave alone.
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
    // None of these tells code from prose, so a double is reworded rather than exempted: an
    // exemption is what a rule of this shape goes green behind.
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

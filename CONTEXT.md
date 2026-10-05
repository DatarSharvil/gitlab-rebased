# Context

Vocabulary for GitLab Rebased: one meaning per word, in schemas, commits and reviews.

## What the tool is

GitLab Rebased builds a personal year-in-review from a GitLab user's activity. Users **fork** the project, set CI/CD
variables, and run a pipeline: a Node CLI queries the GitLab API, Astro builds a static site, GitLab Pages serves it.
A change that only works inside `gitlab-org` breaks every user.

The two halves meet in `src/shared/`, and a module there reaches neither a DOM-only global nor a `node:` builtin; the
common ground — `fetch`, `URL`, `navigator` — is fine. The service holds both halves in one tree, so the
no-`node:`-builtin half also runs over everything its islands reach. Held by `compile:cli` and `src/rules/runtime_reach.test.ts`.

## Gather

**Gather core** — the modules a `gather()` call runs: everything reached from `src/cli/gather.ts` by an import that
survives compilation. It decides nothing about its runtime, the transport, sink, logger and call scope all arriving as
a `GatherRequest`; `main.ts` and the modules only it imports supply the Node runtime to it.

**Call scope** — whose call a request is, while calls overlap, in `src/cli/census.ts`. `asyncLocalScope()` in
`src/cli/async_scope.ts` wraps node's; a runtime without one gets `UNSCOPED`, which charges every request to `UNATTRIBUTED` rather than guessing.

**Sink** — where a gather's output goes, chosen by whoever starts the run: `toDirectory` in `src/cli/run/sink.ts` is
the command line's. A sink is handed a record set only after its schema has passed. Folding the sets back into one
report is `reportFrom` in `src/cli/published_files.ts`, which answers with nothing where a run is a set short, and
leaves what to do about that to the caller.

**Gathered** — what the run has produced so far, in `src/cli/run/gathered.ts`. A processor takes an earlier one's
output off there and never off a sink.

**Declaration** — what a processor says about its place in a run: the one record set it `gathers` with the schema that set
is held to, and what it `takes` off earlier ones. `inRunOrder` in `src/cli/run/run_order.ts` derives the order from
them, so an array index decides only ties, and a name outside `takes` is a type error in `take`. Held by
`declarations.test.ts`.

**Year window** — the UTC year a run is of, end inclusive to the millisecond: `theYear` in `src/shared/years.ts`.

**Run capability** — something the report needs that a run did not get, recorded once per run in
`run_capabilities`, shaped by `src/shared/capabilities.ts`, and shown where the figure would have been. Not absence of data: the statistic is
withheld rather than counted to zero.

**Private work** — what a run's token can read that is not public. A run either includes it, as redacted records in
the private buckets, or is **public-only** and drops it before any bucket; `run_capabilities.privateWork` records which.

## Publishing

**Raw fact** — a field taken directly from a GitLab API response, such as `confidential` or `projectVisibility`. No
flag or computation stands between the API and its value, which is why public schemas assert over these.

**Verdict** — a computed privacy classification: the `isPrivate` returned by `classify` in
`src/cli/publishability/privacy.ts`, which owns the check order for all four record kinds. Derived, so never all a
public schema asserts on.

**Bucketing** — how one record kind reaches its buckets: the facts its verdict reads, the public record, the redacted
one. `bucket()` in `src/cli/publishability/buckets.ts` returns both buckets and the redaction log, and every issue,
merge request and epic goes through it; a starred project is classified and dropped, never bucketed.

**Private aggregate** — a scalar derived from work the user can see but must not publish: a count, a duration, a
total. `population()` in `src/web/projections/population.ts` merges the buckets to compute one; `itemised()` beside it
returns the public bucket alone, the only one content may be read from. Held by `bucket_reads.test.ts`.

**Private content** — a string or an identity originating in non-public work: a title, a description, a URL, a
milestone name, a collaborator's username. Never published, regardless of any client-side toggle.

```
private:  commentCount: z.number()          // an aggregate
public:   commentCounts: [{author, numberOfComments}]  // itemised content
```

**Publishable** — satisfies the invariant:

> A record in a public bucket carries no field whose raw API value indicates
> restricted visibility, and no field sourced from an object whose visibility was
> never checked.

## Pages

**Figure** — a computation a page shows the result of, as against the island that shows it: `mean` in
`src/web/figures/mergeRequestDurations.ts`. It computes over what a projection already handed across, so it cannot
widen a page.

**Reading** — the fields one figure needs, stated as a structural type rather than as a published schema:
`ActivitySources` in `src/web/figures/activity.ts`. A whole record satisfies one, as does a record cut down to exactly
it.

**Projection** — a record family cut down to a reading, through `fields()` and the per-family helpers in
`src/web/projections/`. A page's projections live in one module there, because an island's props are what the page
publishes.

**Island** — a component Astro renders in the browser rather than at build time, named in a template with a `client:`
directive. Astro serialises its props into the HTML, so what it is handed is what the page publishes.

**Showing** — which of a family's two buckets a reader has asked an island for, in `useShowing()` in
`src/web/components/composables/useShowing.ts`. It holds the choice and draws the records off it. The control is
offered only where `withheld()` in `src/web/projections/population.ts` counts a private record, and no toggle can widen
a page — it publishes both buckets either way.

**View** — the body of one page, in that page's own directory and named for it: `OverviewView.astro` is `/overview`.
The fork's route and the service's render the same one, held by `site_pages.test.ts`.

**Chrome** — what is drawn around a view: the layout, the navbar, the footer. None of it reads a report or an
environment; every figure arrives as a prop, accounted for in `doc/generated/DataInterfaceMap.md`.

A page that hands a file to an island without a projection publishes the whole file.
`doc/generated/DataInterfaceMap.md` lists those under `handed whole`, and `src/rules/interface_map.test.ts` fails where
the walk could not tell.

## Serving

What a fork publishes is about its owner, who chose to. These words are for what a visitor is served about somebody
else, who did not.

**Report** — one subject's whole set of published files: `PublishedData` in `src/cli/published_data.ts`.
`user_info.id` says which person it is about; `user_info.username` is what displays and what a URL carries.

**Narrowing** — taking the private records out of a report, in `narrowed` in `src/cli/narrowing.ts`. Upstream of every
projection, which are designed to reach both buckets.

**Store** — where the reports are: one Postgres database, one row each, reached through one connection pool by
`src/service/serving/store.ts`, and beside them the server runs that wrote some. A row is keyed on the subject's
account and the year, found by the username, and `REBASED_DATABASE_URL` names the database.

A route is typed against `ReportStore`: find a report, save one, name its years, close. `Store` adds what an operator
needs — listing reports and runs, and whether the database is reachable — and implements `Sessions`, which holds what a
jar refers to. The in-memory store the tests use mirrors the SQL's folding and ordering through
`src/service/serving/holding.ts`; `theStoreContract` runs one suite against both.

**Provenance** — what the run that wrote a report recorded about itself: the instance it read, when it read it, and
whether the token was the subject's own. No published file carries any of it, so the store's row must.

Whose token it was comes from `run_capabilities.privateWork`; the instance and the time come from the writer, so a
sent report is stored under the instance its sender was verified against, not the one it claims. Every writer builds
its row through `storedReport` in `src/service/serving/provenance.ts`, or, for the loader, whose provenance is
already recorded, `storedReportWith` beside it.

**Sent report** — a report that arrived over the wire: `POST /publish`, answered by `accepted` in
`src/service/publish/accepting.ts`, in the shape both ends read off `src/shared/publishing.ts`. Authorised on
`user_info.id`, and refused unless the account name it claims is its sender's. Stored under the account the instance
answered for. Whatever the flag, `whyImpossible` refuses a year before the account was created or after this one, a
record outside that year, and a public record not at the instance's address for it. With `REBASED_PUBLISH_CHECK=on`,
`checkedAgainst` asks the instance with the sender's token about every record in a public bucket and every public
node of the graph, and refuses the report where one is not returned, is returned confidential, sits where `classify`
finds it private, or, for a record in a public bucket, has another author, assignees, reviewers or participants than
the instance names. Its profiles
are stored as the instance answers for them. That is all it vouches for: counts, diff stats, graph edges, run
capabilities and the private buckets stay the subject's own account of their own work.

**Viewer** — who is signed in, as against the subject the page is about: `Viewer` in
`src/service/authorising/authorisation.ts`. Never read off the browser: it is what the instance answers through
`whoHolds`, asked before the page exists.

**Their own page** — a viewer the instance answered for by the account the report is about, in `theirOwnPage`. Their
report is served whole; every other reading of it is narrowed.

**Authorisation** — what a viewer grants: an authorisation code with PKCE, scope `read_api`, against the one
application the deployment registered, in `src/service/authorising/authorisation.ts`. No offline access is asked for
and signing out hands the token back, held by `viewer_authorisation.test.ts`. `whoHolds` acts on a token only where
`/oauth/token/info` names that application as its issuer and `read_api` in its scope; `POST /publish` also takes the
subject's own personal access token with `read_api`. An instance that does not answer is a refusal.

**Jar** — the one cookie a signed-in browser carries, in `src/service/session/jar.ts`: an opaque reference to a
session, written `HttpOnly` by the server. The authorisation is held in the store against it, for as long as token
info says the token has left and at most a day, or until signing out. The reference says what may be read and never
whose it is. The tab that signed in keeps the token itself, in
`src/service/authorising/browser.ts`, to gather with.

**Rationing** — what the service lets itself ask the instance, in `src/service/serving/rationing.ts`,
held in memory because the service runs one replica. An answer about a token is reused for a minute
or until the token expires, and at most four sessions' tokens are asked about at once. A token a request
presents spends a budget per client and one across all, and a refusal is remembered for a minute. A
publish or a sign-in over budget, or a second publish within the cooldown, is answered 429.

**Shelf** — where a browser puts a gather down, in `src/service/gather/shelf.ts`. Each record set is written as it
arrives, and it keeps what a gather collected and never what it read them with.

**Server run** — a gather the service ran itself, in `gatherOnServer` in `src/service/running/gathering.ts`, started
by `pnpm store:gather`, and refused unless its token is the subject's or it reads their public work alone. It is
written to the store as it goes, with why it stopped, which no route serves.

**Service** — the routes in `src/service/pages/`, built by `astro.config.service.ts` and rendered per request;
`doc/Service.md` is how one is run. A route comes by an answer through `answerFor`, and by nothing else.

**Gate** — a password shared across a deployment, in front of every route but its own page and the two probes:
`src/service/gating/gate.ts`, set by `REBASED_GATE_PASSWORD`. It is not part of who may publish or read.

**Origin check** — what the middleware asks, after the gate, of any request but a GET or HEAD that carries a cookie:
an `Origin` whose host is the request's `Host`, or a 403. `fromThisOrigin` in `src/service/writing/admitting.ts`.
Never `X-Forwarded-Host`, which carries whatever a client sent. Astro's own `checkOrigin` stays off, and
`form_submissions.test.ts` holds the middleware to calling `fromThisOrigin`.

**Service log** — what the service writes about itself: an event from the catalogue in
`src/service/logging/events.ts`, written through `log.write` as one line of JSON under the correlation id the request
arrived with. An event is a state change, a decision the service made or a failure, with a fixed message and every
variable in fields; a dependency's health is written when it changes. Its reader is an operator and a run is somebody
else's, so no field names a subject. Held by `src/rules/service_logs.test.ts` and `swallowed_failures.test.ts`.

**Service metrics** — what the service counts, through `Meters` in `src/service/metrics/meters.ts`, served in
Prometheus text format on a port of its own that Runway's collector scrapes. A label is a route template, a class or
a processor, never a subject or a path: the series budget is shared with every Runway service.
`src/rules/runway_manifests.test.ts` holds the manifests to the port and path it serves.

**Answer** — what the service answers at a subject's address, from `answerFor` in
`src/service/report/answering.ts`: another address to go to, the years it holds and no report, or a page of one. It
decides which, and a route applies it. The address a redirect names is a path on this origin, through `aPathHere`.

**Caching licence** — how long an answer may be kept, decided where it is known whether the reading is the
subject's own: `reportFor` in `src/service/serving/reports.ts` returns it on the report, so nothing downstream
derives it again. A subject's own reading is never kept, held by `answering.test.ts`.

## A CI job log is published too

Job logs on a public project are readable by anyone who can read the project, and
this tool is designed to be forked into one. Use `logger.safe` for progress chatter and `logger.ref` for identifiers
inside failure messages: both say it only where the run's owner reads the log, which is a person's own terminal, and
withhold it from a job log and from the service's.

## Naming and placement

snake_case in the CLI and in `src/rules/`, camelCase in the web app, the service and the shared modules, PascalCase
for a component. A file is named for its subject, so a test takes the name of the module or component beside it. A
test with nothing beside it asserts over the tree rather than over an export; every one of those is in `src/rules/`,
named for what it rules on, beside `tree.ts`, which is how they all read the tree, except
`src/cli/run/declarations.test.ts`.

In the web app and in the service, how many pages or routes reach a module decides where it sits: what one of them
reads sits in that page's or route's own directory, what two read has nowhere to sit but a shared one. Astro routes
every `.ts` under a `pages/` directory, so what one route reads sits in a directory named for that route
(`src/service/report/` for a subject's address), with its test beside it. `src/rules/routed_directories.test.ts` holds
`pages/` to routes alone; nothing checks the count.

The CLI is not held to a count — its directories are the record kinds a run gathers, each holding the processor that
gathers one, and the run's own parts are named in the rule instead. Held by `src/rules/cli_directories.test.ts`. A
query sits beside the processor that sends it.

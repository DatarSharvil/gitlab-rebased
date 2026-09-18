# Context

Vocabulary for working on GitLab Rebased. These words appear in schemas, commit
messages, decision records and review comments, and they mean one thing each.

## What the tool is

GitLab Rebased builds a personal year-in-review from a GitLab user's activity.
Users **fork** the project, set CI/CD variables, and run a pipeline: a Node CLI
queries the GitLab API, Astro builds a static site, GitLab Pages serves it.

The fork-and-run model is load-bearing. A change that only works inside
`gitlab-org` breaks every user, and a pipeline running in someone else's
namespace is the product rather than a detail of how it is shipped.

The two halves meet in `src/shared/`, and a module there reaches neither a
DOM-only global nor a `node:` builtin; the common ground — `fetch`, `URL`,
`navigator` — is fine. Both directions are mechanical: `compile:cli` typechecks
`src/cli/` and `src/shared/` under a DOM-free `lib`, so `window` fails to
compile, and `src/rules/runtime_reach.test.ts` fails the build on a `node:`
builtin or on a package only node resolves.

**Gather core** — the modules a `gather()` call runs, which is everything
reached from `src/cli/gather.ts` by an import that survives compilation. It
decides nothing about the runtime it is in: the transport, the sink, the logger
and the `CallScope` a request is charged under all arrive as a `GatherRequest`,
so the same code serves a command line, a browser and a server. It is held to
the rule above, and the command line's own half — `main.ts`,
`command_line.ts`, `dot_env.ts`, `async_scope.ts` — is what supplies node to
it.

**Call scope** — whose call a request is, while calls overlap. Async context is
the runtime's own, so a run is handed one rather than reaching for either:
`asyncLocalScope()` wraps node's, and `UNSCOPED` is what a runtime without one
gets, which charges every request to `UNATTRIBUTED` rather than guessing. A
browser run therefore knows what a gather cost in total and not what each
processor cost.

It is also blinder on throttling: the rate-limit headers, `Retry-After` on a 429
included, are not exposed to browser JavaScript, so a refusal there falls through
to the client's own backoff. Less rate-limit-aware than the CLI, never more.

## Publishing vocabulary

The CLI reads with a token that can see more than the internet can, and writes
files that get published. These five words separate what may be written from what
may not.

**Raw fact** — a field taken directly from a GitLab API response, such as
`confidential` or `projectVisibility`. No CLI flag or local computation stands
between the API and its value. Public schemas assert over raw facts.

**Verdict** — a computed privacy classification: the `isPrivate` returned by
`classify` in `src/cli/publishability/privacy.ts`, which owns the check order for
all four record kinds. A verdict is derived, so it is the kind of thing that can
be derived differently. It is never the only thing a public schema asserts.

**Bucketing** — how one record kind reaches its buckets: the facts its verdict
reads, the public record it publishes or withholds on its own raw facts, and the
redacted one. `bucket()` in `src/cli/publishability/buckets.ts` takes one and
returns the public bucket, the private bucket and the redaction log; every record
kind goes through it.

**Private aggregate** — a scalar derived from work the user can see but must not
publish: a count, a duration, a total. Private aggregates are a feature, not a
leak. They are the reason a token with private read access earns its keep, and
call sites throughout the web app deliberately merge the public and private
buckets to compute them. That merge is `population()` in
`src/web/projections/population.ts`; `itemised()` beside it returns the public
bucket alone, which is the only bucket content may be read from.

**Private content** — a string or an identity originating in non-public work: a
title, a description, a URL, a milestone name, a collaborator's username. Never
published, regardless of any client-side toggle. The distinction from a private
aggregate is the whole game: _a private record's statistics are scalars; a public
record's are itemised._

```
private:  commentCount: z.number()          // an aggregate
public:   commentCounts: [{author, count}]  // itemised content
```

**Publishable** — satisfies the invariant:

> A record in a public bucket carries no field whose raw API value indicates
> restricted visibility, and no field sourced from an object whose visibility was
> never checked.

## Run capability

**Run capability** — something the report needs that a run did not get, recorded
once per run and shown where the figure would have been. The cause varies — the
instance's edition, the token's grants or what could be read of them, or what the
run was told to gather — so the record is named for the run rather than any one
cause, and `CAPABILITY_LABELS` name the capability without naming why it is
missing. Absence of a capability is not absence of data: the flag stays boolean and
the statistic is withheld rather than counted to zero.

## Where the output goes

**Sink** — where a gather's output goes, chosen by whoever starts the run rather than fixed by the
gather. `toDirectory` in `src/cli/sink.ts` is the command line's, and permanently, because the fork
path may never come to depend on a server or a session. A sink is handed a record set only after its
schema has passed, so a destination added later never moves that gate.

**Gathered** — what the run has produced so far, in `src/cli/gathered.ts`. A processor needing an
earlier one's output takes it off there and never off a sink, because a processor reading its inputs
back out of a destination works only for the callers that chose that destination.
`src/rules/processor_filesystem.test.ts` holds it: a processor names the filesystem nowhere.

## Page vocabulary

The words above decide what the CLI may write. These four decide how much of it
reaches a page, which is a separate question: everything written is on disk, and
only what an island is handed is in the HTML.

**Figure** — a computation a page shows the result of, as against the island that
shows it: `mean` in `src/web/figures/mergeRequestDurations.ts` is one, and so is
`isPerson` beside it, which decides who counts as a person. A figure computes over
what a projection has already handed across, so it cannot widen a page — which
leaves its placement nothing about privacy to settle, and a count of readers to
settle instead: what one page reads sits in that page's directory, and
`src/web/figures/` holds the figures more than one page reads.

**Reading** — the fields one figure needs, stated as a structural type rather than
as a published schema. `ActivitySources` in `src/web/figures/activity.ts` is one: four
record families, and of each the one or two timestamps the year's activity is
weighed by. A whole record satisfies a reading, and so does a record cut down to
exactly it.

**Projection** — a record family cut down to a reading, through `fields()` and the
per-family helpers beside it in `src/web/projections/`, which take a reading's
shared keys and its public-only ones in one call. A page's projections live in one
module named for it — `insightSources.ts`, `codeSources.ts`, `socialSources.ts`,
`statsSources.ts`, `storySources.ts` — because an island's props are what the page
publishes: a figure that starts reading another field is a change to that module
rather than a silently wider page.

**Island** — a component Astro renders in the browser rather than at build time,
named in a template with a `client:` directive. Astro serialises its props into the
HTML, so what an island is handed is what the page publishes, which is why a page
hands it a projection rather than the published data.

**View** — the body of one page, in that page's own directory and named for it:
`OverviewView.astro` is `/overview`. It is handed a report and the little a page
shows that no published file carries — the year, the instance, the hour it was
gathered, and the site every link on it is under — and it decides from those what
each island gets. Two things render it: the route the fork prerenders, off the
report on the build's disk, and the one the service serves, off the store. A served
page is therefore the fork's page rather than a second copy of it, and
`src/rules/site_pages.test.ts` counts the six views against the six pages
`SITE_PAGES` offers and the route that serves them.

**Chrome** — what is drawn around a view: the layout, the navbar and the footer.
None of it reads a report and none of it reads the environment; every figure in it —
whose page this is, which year, which instance, when it was gathered — arrives as a
prop, because a fork build is told all four and a service is told none of them. A
component that read one instead would name whoever the service was built for on a
page about somebody else, and it publishes what it draws: `doc/DataInterfaceMap.md`
accounts for the fields the chrome is handed beside the fields each island is.

Everything under `src/web/projections/` decides what a page publishes; nothing
under `src/web/figures/` can.

## Serving a report

The words above decide what a fork publishes about its owner, who chose to publish
it. These decide what a visitor is served about somebody else, who did not.

**Report** — one subject's whole set of published files: `PublishedData` in
`src/cli/published_data.ts`. `user_info.id` says which person it is about, because a
username can be released and re-registered; `user_info.username` is what displays and
what a URL carries.

**Narrowing** — taking the private records out of a report, in `narrowed` in
`src/cli/narrowing.ts`: each family's private bucket emptied, the graph's private
nodes dropped along with the ids of them the surviving nodes named, and `privateWork`
recorded as an absent run capability, so every include-private control stands down to
the notice. Upstream of every projection, because a projection is designed to reach
both buckets — the activity projection hands the private bucket's timestamps across
one entry per record, and no template guard removes a serialised prop. A report and
its narrowing are two projections of one thing, and which of them a route holds is
decided before it holds either: see **Their own page**.

**Store** — where the reports are: one SQLite file, one row each, in
`src/service/serving/store.ts`, and beside them the **server runs** that wrote some of
them. A report is a blob and gains nothing from being relational; what
a database is for is the rest — the runs, and the counters that come later, which a file
appended to from concurrent requests cannot carry. `ReportStore` is the half a route
reads, and `Store` is that file: a route takes the narrower of the two.
A row is keyed on `user_info.id` and the year, and
found by the username, because that is what a URL carries — and a name two people have
held resolves to whichever of them was gathered under it most recently. It runs in WAL,
so a load and a request do not exclude each other; an open store is that file and a
`-wal` beside it, and only a closed one is the single file to copy.

**Provenance** — what the run that wrote a report recorded about itself: the instance it
read, when it read it, and whether the token was the subject's own. No published file
carries any of it, so a store holding reports from more than one instance, or gathered
by a foreign token, cannot render them correctly unless the row does. It reaches the row
three ways. `src/service/running/load.ts` takes all three off the `.env` a run wrote beside its
output. A **sent report** states the instance alone: the hour is when it arrived, because
the store orders rows by that to resolve a username two people have held and a sender
stating it would be a sender deciding which of them a name is, and whose token it was is
read off the report's own `privateWork` capability, which is the same flag. A **server run**
states the instance it was told to read and takes the hour and the token's owner the same
way a sent report does, for the same two reasons.

**Sent report** — a report that arrived over the wire rather than being loaded beside the
service: `POST /publish`, answered by `accepted` in `src/service/publish/accepting.ts`, in
the shape both ends read off `src/shared/publishing.ts`. The sender presents a credential
rather than carrying a cookie — a cookie is what a browser sends whoever asked it to, and
this route writes — and the instance is asked whose it is. It is authorised on
`user_info.id` and never the username in the payload, and refused unless the account name
the report claims is the one that credential holds: a row is found by the username, so a
report claiming a name its subject does not hold is that name squatted at somebody else's
figures. What arrives goes through the same gate a page's data goes through, which is free
— the schemas already exist — and makes a buggy sender fail at the door.

That gate is against a buggy sender and **not a hostile one**, and the limit is the part
worth stating. The schemas check a report against itself: that a record in a public bucket
also claims **raw facts** consistent with being public. They cannot check a claim is true,
and the public issue schema carries no project visibility at all — so arrival catches a
confidential issue in a public bucket and cannot catch a public-bucket issue from a private
project. A refusal carries field paths and never a value, because the sender's output is a
job log on a project designed to be forked into a public one. Two senders today:
`pnpm report:publish`, and the **/gather** page, which sends what a browser collected when
the reader says so.

**Viewer** — who is signed in, as against the subject the page is about: `Viewer` in
`src/service/authorising/authorisation.ts`. Rarely the same person. Who a viewer is is never read off the
browser: it is whatever the instance answers for the authorisation the browser holds, through
`whoHolds`. `src/service/serving/viewing.ts` asks that of the cookie a request carried, before the page
exists, and an unreadable cookie, an expired one, a refusal or an unreachable instance are all
nobody — which is the page as anyone reads it.

**Their own page** — a viewer the instance answered for by the account the report is about, in
`theirOwnPage`. Their report is served whole; every other reading of it is narrowed, including a
signed-in reader on somebody else's page. The comparison is between the account number the instance
answered and the number in the subject's global id, on the instance the report was gathered from:
account numbers are an instance's own, and usernames are what #170 took out of this answer because
one can be released and re-registered. A report served whole is served under `Vary: Cookie` and
`Cache-Control: private, no-store`, a cache that kept it being the same disclosure by another route.

**Authorisation** — what a viewer grants: an authorisation code with PKCE, against the one
application the deployment registered, in `src/service/authorising/authorisation.ts`. The scope is `read_api` —
read access to everything that account can see, broader than the fine-grained token the fork path
uses and the narrowest GitLab offers, which is why the fork path remains the minimal-grant
alternative. No screen here says any of that; whether one has to is #206. No offline access is
asked for, so there is no
refresh token to keep; the lifetime is read off the `expires_in` that arrived rather than assumed,
a self-managed administrator being able to cut it to 300 seconds with nothing saying so in advance;
and signing out hands it back to the instance, because a token merely forgotten is one the instance
answers for until that lifetime runs out.

**Jar** — where the authorisation is: one cookie, in `src/service/authorising/browser.ts`. A cookie rather than
the tab's own storage because a cookie is the only thing a browser sends on a plain navigation, and
which projection of a report to render is chosen before the page exists. It is also the
thing anyone with the console open can rewrite, so it carries what may be read and never whose it
is: a cookie naming a person is a cookie that says whose private figures to serve, written by
whoever wanted them. It is written with the lifetime the instance issued, so the browser drops it
when it stops being a credential — and the request in flight stays in the tab instead, the verifier
proving it being a secret with no reason to travel. `src/rules/viewer_authorisation.test.ts` is what
keeps all of that true of the code rather than only of the copy.

**Shelf** — where a browser puts a gather down, in `src/service/gather/shelf.ts`. A run is minutes, and the
tab it runs in loses to being backgrounded and to a phone reclaiming it, so each record set is
written as it arrives rather than the report at the end. Filed under the account and the year, the
account being what cannot change hands — so a run is found again by whoever the instance answers
for, and a page with nobody signed in has nothing to look one up by. It keeps the records a gather
collected and never what it read them with: the credential lives in the **jar**, which the browser
drops when the instance stops answering for it.

**Server run** — a gather the service itself ran, in `gatherOnServer` in
`src/service/running/gathering.ts`, started by `pnpm store:gather` and stored where the routes answer
out of. The same core the command line and the browser run, so the report is the same report;
what differs is the runtime's own. The run is kept in the store as it goes, because a run is minutes:
a row written only at the end would leave nothing to read while one was going, and a run that stopped
would be a gap rather than a record of one that failed. Why it stopped is kept with it and served on
no route — what a run was reading is the subject's work, and #187 is what groups that into something a
route may answer with. The run itself narrates nothing: `logger.safe` and `loggableRef` withhold
where `CI` is set, a fork's job log being published, and say it where it is not — which is a person's
own terminal, and is also a server, whose log is the operator's while the run is of somebody else's
year. It is not a path for somebody waiting, throttles being per user and per address; batch
precompute is #193.

**Service** — the routes under `src/service/`, built by `astro.config.service.ts` and
rendered per request: `/<subject>/<year>`, and every other page of that report under it —
`/<subject>/<year>/overview` and its four siblings, one route with the page in the address rather
than six repeating what picks the report; `/<subject>`, which sends a reader on to the newest
year held of them rather than being a second address for it; `/`, where somebody who knows no username arrives and
signing in is decided; `/authorised`, the one address an instance sends a browser back to, which
carries a code rather than a subject; `/reports/<subject>`, which answers with the years that
subject has a report here and nothing else; `/gather`, which answers nothing at all while it runs —
the run it starts is the browser's and reads the instance directly — and `/publish`, the one route a
report arrives at whatever produced it. A route comes by a report through
`reportFor` in `src/service/serving/reports.ts`, which finds it in the store, puts it through the
gate every page's data goes through, and narrows it unless the viewer is its subject — so a route
never holds what it must not publish. Both halves of the address pick the report rather than confirm the only one
there is: a year no report here is of finds none, and the year the page is then of is the
row's rather than the path's, because every island filters its
records by the year it is handed and a report served under another would render a page
that is complete, well-formed and empty. An address naming a page the site does not have is a miss
too, rather than the story of a year nobody asked for. Which years a subject has is the answer a
miss carries and the control a reader moves between years with, both being what an address anyone
can ask for already says — and it sits in the navbar beside the sign-in, both being the site's
rather than a page's. Every link a served page renders is under the subject and the year it is of,
so a reader moving between the pages of a report stays in that report. The fork path is untouched
by all of it:
`astro.config.ts` prerenders its six routes and names no adapter, nothing the fork
compiles reaches `src/service/`, and `src/rules/fork_build.test.ts` holds the two apart.

**Caching licence** — how long an answer may be kept, decided beside which projection of the report
it is, in `src/service/report/caching.ts`: a finished year cannot change, so the page of it need
never be built again. Kept by a shared cache and revalidated by the reader, because the licence has
to stay revocable — #202 means some stored finished-year reports are wrong, and a year in a reader's
own cache is a wrong page nobody can purge. The year still being gathered is kept briefly, a miss no
longer than that — an address a report has not been published to is one that will start answering —
and a subject's own reading not at all.

## Two consequences people get wrong

**"Not rendered" is not "not published."** A field guarded in a template is still
in the serialised props for anyone reading source. The only field that is not
exposed is the field that was never written.

**A CI job log is published too.** Job logs on a public project are readable by
anyone who can read the project, and this tool is designed to be forked into one.
Interpolating a project or group path into a log line publishes it. Use
`logger.safe` for progress chatter, which is withheld entirely under CI, and
`loggableRef` for identifiers inside failure messages, which keeps the failure
visible while withholding the path.

## How a file is named

snake_case in the CLI and in `src/rules/`, camelCase in the web app, the service and
the shared modules, PascalCase for a component. A file is named for its subject, so a test
takes the name of the module or component beside it. A test with nothing beside it
has no subject: it asserts over the tree rather than over an export, and every one
of those is in `src/rules/`, named for what it rules on — beside `tree.ts`, the one
module there with a test of its own, which is how they all read the tree.

## Where a module goes

In the web app and in the service, how many pages or routes reach a module is what
decides: what one of them reads sits in that page's or route's own directory, and
what two read has nowhere to sit but a shared one. Nothing about the module itself
comes into it, because a projection settled what a page can see before the module
saw any of it. `src/rules/module_placement.test.ts` walks the import graph from
every page and every route and fails the build on a module sitting anywhere else,
so this is counted rather than remembered.

The service's shared directories are `authorising/` and `serving/`, which is the
line the two rules beside that one already draw: what may hold a credential, and
what may read or narrow a report. `testing/`, `pages/` and `running/` are decided
by something else — what the service runs rather than serves, the loader and the
gather, is reached by no route, so no count places either.

The CLI is not held to a count. Its directories are the record kinds a run
gathers, and what every processor reaches sits above them.

## Build and verify

```
pnpm fixtures:generate                # writes tmp/published/*.json with no token
pnpm lint                             # biome, eslint, prettier --check
pnpm test                             # vitest — the publishability invariant suites live here
pnpm compile:cli                      # tsc over src/cli
pnpm astro sync && pnpm compile:vue   # vue-tsc
pnpm compile:astro                    # astro check — the only job that sees .astro frontmatter
pnpm astro:build                      # the fork's static site
pnpm service:build                    # the service, which is a second config and a second output
```

Run all of them; CI runs the same commands. `compile:vue` and `astro:build` read
`tmp/published/*.json`, so they need `fixtures:generate` or a real CLI run before
they will resolve their imports.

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

**Pacing** — at most N requests leaving an account in any trailing 60 seconds, held by the account's pause in
`src/cli/rate_limit.ts`. N is 90 unless set, and a GitLab header can lower it, never raise it. Whatever shares an
account shares its pause: the token check and the gather, the queue's server runs and the publish check. A gather built
without one is not paced.

**Envelope** — several GraphQL operations in one POST: `fetchEnvelope` in `src/cli/client.ts`. GitLab counts it as one
request and answers each operation on its own, but sums complexity and query text across it, so going over either
fails all of them.

**Sink** — where a gather's output goes, chosen by whoever starts the run: `toDirectory` in `src/cli/run/sink.ts` is
the command line's. A sink is handed a record set only after its schema has passed. Folding the sets back into one
report is `reportFrom` in `src/cli/published_files.ts`, which answers with nothing where a run is a set short, and
leaves what to do about that to the caller.

**Gathered** — what the run has produced so far, in `src/cli/run/gathered.ts`. A processor takes an earlier one's
output off there and never off a sink.

**Declaration** — what a processor says about its place in a run: the one record set it `gathers`, held to that set's
schema in `RECORD_SETS` in `src/cli/run/gathered.ts`, and what it `takes` off earlier ones. `inRunOrder` in `src/cli/run/run_order.ts` derives the order from
them, so an array index decides only ties, and a name outside `takes` is a type error in `take`. Held by
`declarations.test.ts`.

**Year window** — the UTC year a run is of, end inclusive to the millisecond: `withinTheYear` in `src/shared/years.ts`.

**Run capability** — something the report needs that a run did not get, recorded once per run in
`run_capabilities`, shaped by `src/shared/capabilities.ts`, and shown where the figure would have been. Not absence of data: the statistic is
withheld rather than counted to zero.

**Private work** — what a run's token can read that is not public. A run either includes it, as redacted records in
the private buckets, or is **public-only** and drops it before any bucket; `run_capabilities.privateWork` records which,
and unlike every other run capability it is shown nowhere.

## Publishing

**Raw fact** — a field taken directly from a GitLab API response, such as `confidential` or `projectVisibility`. No
flag or computation stands between the API and its value, which is why public schemas assert over these.

**Verdict** — a computed privacy classification: the `isPrivate` returned by `classify` in
`src/cli/publishability/privacy.ts`, which owns the check order for all four record kinds. Derived, so never all a
public schema asserts on. `Verdicts` in `verdicts.ts` beside it is the one `Classifier` a run builds, in `gather()`,
and hands every processor.

**Bucketing** — how one record kind reaches its buckets: its fields, declared once as shared or one side's, from which
both schemas derive; the facts its verdict and raw-fact check read; the values of each side. `bucket()` in
`src/cli/publishability/buckets.ts` applies the raw-fact check and returns both buckets and the redaction log; every
issue, merge request, epic and contribution goes through it.

**Contribution** — one thing GitLab's contribution calendar counts, read off the Events API: a push, an issue
opened or closed, a merge request opened, merged, closed or approved, a comment, a design changed. Published as its
date and action alone.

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
`src/web/dashboard/useShowing.ts`. It holds the choice and draws the records off it. The control is
offered only where `withheld()` in `src/web/projections/population.ts` counts a private record, and no toggle can widen
a page — it publishes both buckets either way.

**Record filter** — an island's choices over a family by role: the role, the project and Showing, in
`useRecordFilter()` in `src/web/dashboard/useRecordFilter.ts`. A choice no longer offered resets to "All".

**Trend series** — the series of each role laid on one category axis, in order, by `trendSeries()` in
`src/web/dashboard/trendSeries.ts`.

**View** — the body of one page, in that page's own directory and named for it: `DashboardView.astro` is `/dashboard`.
The fork's route and the service's render the same one, held by `site_pages.test.ts`.

**Page data** — what one page's islands are handed, computed off a report by that page's function beside its
projections: `dashboardData` in `src/web/projections/dashboardSources.ts` is `/dashboard`'s. A view takes it and no report, and the
fork's route computes it at build time. The service computes every page's when a report is stored, keeps it
per report and page with the `PAGES_VERSION` that computed it, and computes it again from the stored report the first
time a page of another version is asked for.

**Dashboard** — every figure of a year on one page, `/dashboard`, its cards in five sections: activity, merge
requests, issues and epics, code, people. In dark mode its title is the cover's headline, on the title backdrop.

**Chrome** — what is drawn around a view: the layout, the action bar, the footer. None of it reads a report or an
environment; every figure arrives as a prop, accounted for in `doc/generated/DataInterfaceMap.md`.

**Branded moment** — a large display element styled outside the design system on purpose: a frame, a view's title.
Anything a reader operates or reads a figure off — a control, a chart, a card — is not one, and follows Pajamas.
_Avoid_: hero, custom section, off-system

**Frame** — one pinned, full-height screen of the Rebased story on the homepage. A content frame pairs a figure and its
context with a visualisation that illustrates what the copy already states, so it is a branded moment whole and its
visualisation is not a chart; the cover opens them, on The start's room with its labels held back, and the reader's card
closes them. The first eight content frames are the journey's parts, numbered "03 / 08" in their eyebrow; Build with
GitLab and Your builder type follow them. A reader steps between frames as parts: "Part 3 of 12". A Storybook story is
always called that in full, never a story.
_Avoid_: slide, chapter, Storybook "story" unqualified

**Frame copy** — what a content frame says, in two parts: a headline whose key figure is set in orange, and a body in
the second person that carries the reader's other figures. A clause whose figure the run withheld is left out, never
filled.
_Avoid_: slide text, blurb, fact, caption

**Road** — the one path through every room, left to right in the order of the frames: lit up to its head, orange
cooling through pink to purple behind it, and faint ahead of it, stepping up or down at the edge between rooms. Its
head stands in each room where that room's visualisation is drawn about it, and carries the light between rooms. The
cover and the reader's card have none.
_Avoid_: thread, trail line, path, walker

**Lead block** — the orange square on the road's head while the opening frame shows a run, ringed once the run is
stored. The story carries one on every frame, read as a run: its cover queued, each part a record set arriving, The
main road stored.
_Avoid_: protagonist, cursor, block grid

**Opening frame** — the cover's stage, without the cover's copy, that every service page stands on.
_Avoid_: ground, service ground, theme

**Record-set meter** — the opening frame's road while it shows a run: its head walks from the road's left end to the
campfire as record sets arrive, and stands still while GitLab holds the run.
_Avoid_: progress bar, meter bar

**Ink stop** — a mark on the record-set meter where its head will stand once a set still to come arrives, in that set's
ink. The next one is lit.

**HUD** — a run's figures where a frame carries its eyebrow: `QUEUE 03`, `RECORD SETS 04 / 09`, `HELD 04 / 09`,
`GATHERED 09 / 09`.
_Avoid_: status bar

**Veil** — a darkening of the fog: one behind the copy column of every page and frame, and one over the opening
frame's whole scene while a run is queued, gathering or stored.
_Avoid_: overlay, scrim, vignette

**Room** — the lit patch of a content frame where its visualisation sits, drawn about the road's head. A
room is how a frame looks, not a unit of the story: it carries no copy or figure of its own.
_Avoid_: level, scene, slide

**Place** — what a room is dressed as, after the quest map: a gate, a road of footprints, a fenced calendar, a meadow,
a camp, a range of stars, a climb, a gathering of hearts, a banner, a builder's scene. Its things count what the copy
says, each tree or footprint or star standing for a stated number.
_Avoid_: biome, location, theme

**Fog** — the dark over the stage outside the room and the light at the road's head.
_Avoid_: vignette, mask, overlay

**Backdrop** — the repeating pattern the light reveals behind a room: stars, cells, void or forest, chosen to suit
its place.
_Avoid_: background, wallpaper, texture

**Title backdrop** — the forest backdrop in fog behind the dashboard's title and first cards, in dark mode only:
fainter than the opening frame's, gone by the foot of the first screen, with no road and no lead block.
_Avoid_: ground, hero, dashboard theme

**Archetype** — the one of six kinds a reader's year is read as: Guardian, Mentor, Engine, Pioneer, Refactorer,
Artisan, decided by how much they reviewed against wrote, how much they merged, and what they added against removed.
_Avoid_: personality, code personality, Machine, Builder

**Card** — the reader's year as a trading card, closing the story: their handle, their archetype in its builder's
scene with the figure that earned it, and what they shipped and reviewed. Their link's preview and the image they
share show the same card.
_Avoid_: imprint, badge, avatar

**Rebased component** — this app's recreation of a Pajamas component, named `Rebased<Name>`: `RebasedButton`. It
carries only the props and states the app uses today, copied from `@gitlab/ui` where one fits. A `Gl` name means
imported from `@gitlab/ui`, never recreated.
_Avoid_: Gl component, wrapper, design-system component

A page that hands a file to an island without a projection publishes the whole file.
`doc/generated/DataInterfaceMap.md` lists those under `handed whole`, and `src/rules/interface_map.test.ts` fails where
the walk could not tell.

## Serving

What a fork publishes is about its owner, who chose to. These words are for what a visitor is served about somebody
else, who did not.

**Report** — one subject's whole set of published files: `PublishedData` in `src/cli/published_data.ts`.
`user_info.id` says which person it is about; `user_info.username` is what displays and what a URL carries.

**Public report** — the only report the service holds: `PublicReport` in `src/service/serving/publicReport.ts`, a
report carrying no **private work**. `publicReport` makes one, or refuses naming where private work is carried, at
every way in: a sent report, a server run, a load, and a stored row read back.

**Store** — where the reports are: one Postgres database, one row each, reached through one connection pool by
`src/service/serving/store.ts`, and beside them the server runs that wrote some and the record sets of one that
stopped. A row is keyed on the subject's account and the year, found by the username, and `REBASED_DATABASE_URL` names
the database. It holds public work only: every writer stores a **public report** through `save` on `Reports` in
`src/service/serving/reports.ts`, which computes its page data, and `savedSet` in `src/service/running/gathering.ts`
refuses a record set carrying any **private work**.

A route is typed against `Reports`, from `theReports()`: save a report, find a page of one, its stamp or its
subject's years. `Store` adds what an operator needs — listing reports and runs, whether the database
is reachable, closing it — and what a subject needs to take a year down with its runs and record sets, and implements
`Sessions`, which holds what a jar refers to. The in-memory store the tests use mirrors the SQL's folding and ordering
through `src/service/serving/holding.ts`; `theStoreContract` runs one suite against both.

**Provenance** — what the run that wrote a report recorded about itself: the instance it read and when it read it.
No published file carries either, so the store's row must.

Both come from the writer, so a
sent report is stored under the instance its sender was verified against, not the one it claims.

**Sent report** — a public report that arrived over the wire: `POST /publish`, answered by `accepted` in
`src/service/publish/accepting.ts`, in the shape both ends read off `src/shared/publishing.ts`. Authorised on
`user_info.id` against the session it came from, and refused unless the account name it claims is its sender's.
Whatever the flag, it refuses any private work before it asks the instance anything, and `whyImpossible` refuses a
year before the account was created or after this one, a record outside that year, and a public record not at the
instance's address for it. With `REBASED_PUBLISH_CHECK=on`, `checkedAgainst` asks as the service account, never the
sender: about the sender's account id, refused under another name, and every record in a public bucket. It refuses
the report where one is not returned, is returned confidential, sits where `classify` finds it private, or has another
author, assignees or reviewers than the instance names. Its profiles
are stored as the instance answers for them. That is all it vouches for: counts, diff stats,
contributions and run capabilities stay the subject's own account of their own work.

**Browser gather** — the public-only fallback to a server run: a gather in the subject's own tab, on its gather grant,
sent as a sent report. It tells `POST /gathered` that it started and how it ended, which **service metrics** count.
`/gather`, `POST /publish` and `POST /gathered` are served only with `REBASED_BROWSER_GATHER=on`.

**Viewer** — who is signed in, and so who may send a report or ask for a run: `Viewer` in
`src/service/authorising/authorisation.ts`. Never read off the browser: it is what the instance answers through
`whoHolds`.

**Authorisation** — what a viewer grants: an authorisation code with PKCE against the one application the
deployment registered, in `src/service/authorising/authorisation.ts`, for one of two grants. Signing in asks for
`read_user`, and `whoHolds` acts on a token only where `/oauth/token/info` names that application as its issuer and
`read_user` alone as its scope. A gather grant is `read_api`, held by the tab that asked for it and sent to the
service by no request. No offline access is asked for and signing out hands both back, held by
`viewer_authorisation.test.ts`. An instance that does not answer is a refusal.

**Jar** — the one cookie a signed-in browser carries, in `src/service/session/jar.ts`: an opaque reference to a
session, written `HttpOnly` by the server. The authorisation is held in the store against a digest of it, the token
sealed under `REBASED_SESSION_KEY` by `src/service/session/sealing.ts`, for as long as token info says the token has
left and at most a day, or until signing out. `sessionsLapsed` deletes a lapsed one within ten minutes. The
reference names a session and never whose it is.

**Rationing** — what the service lets itself ask the instance, in `src/service/serving/rationing.ts`,
held in memory because the service runs one replica. An answer about a session's token is reused for ten
minutes, and about a token a request presents for a minute, never past the token expiring. Starting a run,
publishing and taking a year down ask again. At most four sessions' tokens are asked about at once. A token
a request presents spends a budget per client and one across all. A refusal is remembered for a minute. A
sign-in over budget, or a second publish within the cooldown, is answered 429.

**Shelf** — where a browser puts a gather down, in `src/service/gather/shelf.ts`. Each record set is written as it
arrives, and it keeps what a gather collected and never what it read them with.

**Server run** — a gather the service ran itself, in `gatherOnServer` in `src/service/running/gathering.ts`, started
by a signed-in subject for themselves through `POST /runs`, or by an operator through `pnpm store:gather` or
`/operator`. Always as the service account and public-only. It is written to the store from the moment it is
queued, with why it stopped, which only Recent runs on `/operator` serves. While a `429` holds the account's
one pause, from `aPause` in `src/cli/rate_limit.ts`, a run is waiting, and says until when. One still going after
`RUNS_AT_MOST_MS` is ended as having run too long.

**Stop reason** — why a gather stopped, as one of `STOP_REASONS` in `src/shared/gatherEndings.ts` and never the
failure's text, which can name a subject's projects. `reasonFor` in `src/service/gather/gathering.ts` reads it off the
failure's causes, `other` where it knows none. A run's row, a metric's label and `Gather ended` carry it.

**Run handle** — all a server run writes and all it reads of the run before it: `RunHandle` beside `gatherOnServer`.
The queue in `src/service/running/queue.ts` hands one that writes nothing once its year is dropped, and nothing but a
finished record set once the service is shutting down; `gatherAsAsked` beside it hands one straight to the store.

**Service** — the routes in `src/service/pages/`, built by `astro.config.service.ts` and rendered per request;
`doc/Service.md` is how one is run. A route comes by an answer through `answerFor`, and by nothing else. What a route
is sent is accepted through `theSending` in `src/service/serving/mode.ts`, the one module that reads the mode.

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
Prometheus text format on a port of its own that Runway's collector scrapes. A label is a route template, a class, a
report page or a processor, never a subject or a path: the series budget is shared with every Runway service.
`src/rules/runway_manifests.test.ts` holds the manifests to the port and path it serves.

**Answer** — what the service answers at a subject's address, from `answerFor` in
`src/service/report/answering.ts`: another address to go to, the years it holds and no report, a page of one, or that
the page the reader holds is unchanged. It decides which, and a route applies it. The address a redirect names is a
path on this origin, through `aPathHere`.

**Caching licence** — how long an answer at a subject's address may be kept: `CACHING` in
`src/service/serving/reports.ts`, the same hour for every year and for a miss. A page's `ETag` is when its report was
gathered, the years held of its subject and the process serving it; a reader holding it is answered 304 out of
`stampOf`, which reads no report.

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
`pages/` to routes alone; nothing checks the count. The Dashboard counts its sections the same way: what one reads sits
in its folder under `src/web/dashboard/`, and what two read sits in `src/web/dashboard/`.

The CLI is not held to a count — its directories are the record kinds a run gathers, each holding the processor that
gathers one, and the run's own parts are named in the rule instead. Held by `src/rules/cli_directories.test.ts`. A
query sits beside the processor that sends it.

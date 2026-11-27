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
survives compilation. The transport, sink, logger and call scope all arrive as a `GatherRequest`, from the command
line's `main.ts` or from a server run.

**Call scope** — whose call a request is, while calls overlap, in `src/cli/census.ts`. `asyncLocalScope()` in
`src/cli/async_scope.ts` wraps node's.

**Pacing** — at most N requests leaving an account in any trailing 60 seconds, held by the account's pause in
`src/cli/rate_limit.ts`. N is 90 unless set, and a GitLab header can lower it, never raise it. Whatever shares an
account shares its pause: the token check and the gather, and the queue's server runs. A gather built without one is
not paced.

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
`src/cli/publishability/privacy.ts`, which owns the check order for every record kind. Derived, so never all a
public schema asserts on. `Verdicts` in `verdicts.ts` beside it is the one `Classifier` a run builds, in `gather()`,
and hands every processor.

**Bucketing** — how one record kind reaches its buckets: its fields, declared once as shared or one side's, from which
both schemas derive; the facts its verdict and raw-fact check read; the values of each side. `bucket()` in
`src/cli/publishability/buckets.ts` applies the raw-fact check and returns both buckets and the redaction log; every
issue, merge request, epic, contribution and award goes through it.

**Contribution** — one thing GitLab's contribution calendar counts, read off the Events API: a push, an issue
opened or closed, a merge request opened, merged, closed or approved, a comment, a design changed. Published as its
date and action, and a public one with its project.

**Achievement** — what a group defines and can award: a name, a description, an image, the awarding group.

**Award** — one achievement given to the reader, on a date. Public only where its awarding group passes the group
check and the reader shows it on their profile. One whose group fails is published as its date alone; one the reader
hides is not read at all.
_Avoid_: badge, which GitLab uses for project badges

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
requests, issues and epics, code, people. A private year gets one panel of its facts instead, from
`dashboardLayout()`.

**Collaborator** — anyone but the reader, and no bot, that the reader's public work names as author, reviewer,
committer or commenter: `isCollaborator` in `src/web/figures/people.ts`. Shown by username and by what the reader did
with them, never by a profile: no run asks for one.
_Avoid_: contact, connection, network

**Chrome** — what is drawn around a view: the layout, the action bar, the footer. None of it reads a report or an
environment; every figure arrives as a prop, accounted for in `doc/generated/DataInterfaceMap.md`.

**Branded moment** — what every page is, the run's look being the only one: the levels, the dashboard and its charts,
each service page and every control, in GitLab Sans and GitLab Mono at the run's type scale, on square tiles or, for the
dashboard's panels, hairlines, in the chart gallery's ramps. It comes from `src/web/styles/kit.css`, the tiles in
`src/web/styles/theme.css` and the chart theme in `src/web/components/charts.ts`. Pajamas stays as plumbing, its tokens
and `gl-*` utilities, text colours such as `gl-text-subtle` among them, and sets how nothing looks.
_Avoid_: hero, custom section, off-system

**Level** — one playable place in the run on the homepage, each a module in `src/web/index/game/levels/` handed only
its own figures. `storyLevels()` in `src/web/index/storyLevels.ts` decides which are shown: Boot and Your class always,
any other only where its figure is present and not zero. Its list is the order played: two nights that each end in a
dawn, then four levels indoors. A level's `kitId` is the kit's number for it, not its place in the run. The run opens
on Boot and closes on the card. A level's Storybook stories are `Levels/<name>`; a Storybook story is always called
that in full, never a story.
_Avoid_: frame, slide, chapter, room, scene, Storybook "story" unqualified, contributor level

**Contributor level** — GitLab's Level 1 to 5 award for contributing to GitLab itself, on gitlab.com only. Always in
full: a bare "level" is a place in the run.

**Contributor journey** — GitLab's contributor levels, Notable Contributor and hackathon places, awarded by
`gitlab-org/achievements` on gitlab.com only. Its awards other than a contributor level are journey tags: one awarded
in the year becomes the card's tag.

**Level copy** — what a level says, in two parts: a headline whose key figure is boxed, and a body in the
second person that carries the reader's other figures, with a counter line that counts up as the level fills. A clause
whose figure the run withheld is left out, never filled. Four payoffs end on a moment, one record of the year named
where it is public, which a short screen keeps when it drops the body.
_Avoid_: frame copy, slide text, blurb, fact

**Start screen** — the menu the run opens on and pauses on, over the gate field, in `StartScreen.vue`: Start and
Dashboard, and once the reader is a visitor or has reached the card in this browser, Level select, the card and Bug run.
Where the run plan offers another journey, Other journeys, after Start or after Continue and Restart, opens them: the
collaboration route or the code route, keeping the archetype, and after Continue starting that route from Boot; or,
headed Sample years, the sample years by their route's name and the way back from one. It is hidden in a paused level
of the reader's own year. Start and a picked level fly the field into the runner, the card's option streams it into the
card, Bug run plays over it, and the end screen's Main menu and R stream it back. Menu or Esc in a level closes the field onto the runner and opens the start
screen over the paused level, Continue and Restart first; Continue flies back in. An owner who left a level past Boot
gets them too on coming back in the same tab, Continue opening that level on the route it was left on, until they reach
the card. A link with a hash (`#card`, `#big-climb`) goes past it, onto the collaboration route for a place only that
one shows where the year is offered it, and so does `#from-loader`, the loader's Start, which opens straight onto Boot
and then leaves the address, so Back and a reload come to the start screen. On the service, Bug run first opens its own
menu, Start to play and Leaderboard for the board's page, and Esc steps back one menu at a time.
_Avoid_: title screen, landing

**Runner** — the reader's character: beams in on a pad, runs, jumps, double jumps and glides through a level, and beams
out on the pad at its end. Brand orange belongs to the runner, a collectible's glow, the HUD's marker and the flash on
a HUD or caption figure that changed; elsewhere in a level it appears only where the kit draws it. Outside a level it marks you: the menu's cursor, and your own row on the
leaderboard.
_Avoid_: player, protagonist, avatar, lead block

**Collectible** — the object above a ledge in most levels; each one taken widens the runner's visor light and lights
more of its collar. What the reader reads calls it an artifact, the kit's word: the HUD, Boot and the end screen.
_Avoid_: artifact, which here is a claude.ai page

**Side quest** — a small game beside the run, not a level: its own map, rules and score, in `src/web/sideQuest/`,
handed where it is played and never a figure. Bug run, a placeholder name, is the first, played from the start screen,
on the loader and on the service at `/bug-run`.
_Avoid_: minigame, easter egg, level

**Leaderboard** — every signed-in account's best Bug run score, one row each, all time, on the service at
`/bug-run/leaderboard`: rank, username, emblem and score, twenty rows a page. Equal scores share a rank, the earlier
first, and a search keeps each row's rank on the whole board. A fork has none.
_Avoid_: high scores, ranking, scoreboard

**Gate field** — a dithered beam over a breathing grid. Every service page stands on it, with the HUD, except while a
gather is queued, running or just whole: then the page is the loader, its field filling as the record sets arrive.
_Avoid_: opening frame, ground, service ground, theme

**HUD** — a run's figures around the edge of the screen: in a level, its number among the levels shown (`04 / 09`), its
objective and the collectibles carried; on a service page, `QUEUE 03`, `FETCHING 04 / 08`, `HELD 04 / 08`,
`GATHERED 08 / 08`, and on the leaderboard `PAGE 02 / 07`.
_Avoid_: status bar

**Place** — what a level is dressed as: a boardwalk, glow water, a camp, beacons, a climb, a stilt village, a canal.
Its things count what the level copy says, each plank or bud or window standing for a stated number.
_Avoid_: biome, location, theme

**Archetype** — the one of six kinds a reader's year is read as: Guardian, Mentor, Engine, Pioneer, Refactorer,
Artisan. Each reads one signal of the year against a typical one: reviews per change written, people per change
touched, merges per active day, lines added per line removed, the share of changes that remove more than they add, and
lines per change. A year with no merge, or more than 40 comments, approvals, issues opened or closed and design changes
per merge, and a private year, read the year's contributions instead: approvals per thing opened, people per comment or
approval, contributions per active day, and the shares that open, close or are design changes. Read once, it is kept on
every route the year plays. The furthest lean decides; a year that leans nowhere is the Artisan, and a run that
withheld line counts picks from the three signals that need none. Every year has one.
_Avoid_: personality, code personality, Machine, Builder

**Code route** — the run every year the run can count plays first, merges or none. `runPlan()` in
`src/web/index/runPlan.ts` plans it, and offers the collaboration route beside it where the year has a comment, an
approval, an issue opened or closed or a design change.

**Collaboration route** — the run a year with one of those can choose instead, never the one it starts on. It plays
the code route's places fed by the first contribution, comments, public contributions per project and contributions
per month, with The studio, for approvals and designs, indoors in the day between the two nights.

**Private year** — a year with no merge and nothing else the run can count, its work all in projects Rebased cannot
read. Never an empty year to a reader.
_Avoid_: empty year, zero year

**Sample year** — an invented year a private year is offered to play, one on each route: `sampleYear()` in
`src/web/index/sampleYears.ts`. The HUD, Boot and the card say it is a sample, its card has no Share and no Save image,
and nothing of it is kept as the reader's: no finished run, no saved place.
_Avoid_: demo year, example year, sample card

**Emblem** — an archetype's shape, one per archetype, drawn three ways: flat at the top of the dashboard, as the relic
Your class assembles, and in depth in the card's art panel. What the reader reads calls the Your class drawing a relic,
the kit's word.
_Avoid_: symbol, relic, builder's scene, icon, badge

**Card** — the reader's year as a card, closing the run: their handle, their archetype, the three numbers of their year
they pick, and an art panel drawn in their archetype's look. Its tag, months and first picks follow the signals the
archetype was read on, whichever route is played. Their link's preview and the image they share show the same
card. What the reader reads calls the card of another archetype, previewed under All archetypes, an imprint, the kit's
word.
_Avoid_: imprint, badge, avatar, trading card

**Foil** — the card's iridescent frame, in its archetype's colours.
_Avoid_: border, holo, rim

**Invitation** — what a page offers a reader whose page it is not: "Play your own", a pill on the
start screen and on each level, and the end screen's main action, from `useInvitation()` in
`src/web/index/invitation.ts`. The service's `ViewerMenu` meets the reader as owner or visitor, and only a visitor is
invited, so a fork, having no service, invites no one.
_Avoid_: CTA, call to action

**Rebased component** — this app's own component, named `Rebased<Name>`: `RebasedButton`. It carries only the props
and states the app uses, and one look, the run's: a control draws from the `--kit-*` values in
`src/web/styles/kit.css`, a card or a stat from the tiles in `src/web/styles/theme.css`. A dashboard panel is the one
exception: its card `unboxed`, its stats `hairline`, both on the tiles' edge. No other prop chooses another look, and
none wraps `@gitlab/ui`: a `Gl` name means imported from it, never recreated.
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
every way in: a server run, a load, and a stored row read back.

**Store** — where the reports are: one Postgres database, one row each, reached through one connection pool by
`src/service/serving/store.ts`, and beside them the server runs that wrote some, the record sets of one that stopped
and the visits `countedVisit` in `src/service/measuring/counting.ts` counted. A row is keyed on the subject's account
and the year, found by the username, and `REBASED_DATABASE_URL` names the database. It holds public work only: every
writer stores a **public report** through `save` on `Reports` in `src/service/serving/reports.ts`, which computes its
page data, and `savedSet` in `src/service/running/gathering.ts` refuses a record set carrying any **private work**.

A route is typed against `Reports`, from `theReports()`: save a report, find a page of one, its stamp or its
subject's years. `Store` adds what an operator needs — listing reports and runs, whether the database
is reachable, closing it — and what a subject needs to take a year down with its runs and record sets, and implements
`Sessions`, which holds what a jar refers to and when its subject first came in a season. The in-memory store the
tests use shares the SQL's instants, seasons and paging through `src/service/serving/holding.ts`; `theStoreContract`
runs one suite against both.

**Provenance** — what the run that wrote a report recorded about itself: the instance it read and when it read it.
No published file carries either, so the store's row must.

**Viewer** — who is signed in, and so who may ask for a run: `Viewer` in
`src/service/authorising/authorisation.ts`. Never read off the browser: it is what the instance answers through
`whoHolds`.

**Authorisation** — what a viewer grants: an authorisation code with PKCE against the one application the
deployment registered, in `src/service/authorising/authorisation.ts`. Signing in asks for `read_user`, and `whoHolds`
acts on a token only where `/oauth/token/info` names that application as its issuer and `read_user` alone as its
scope. No offline access is asked for and signing out hands it back, held by `viewer_authorisation.test.ts`. An
instance that does not answer is a refusal.

**Jar** — the one cookie a signed-in browser carries, in `src/service/session/jar.ts`: an opaque reference to a
session, written `HttpOnly` by the server. The authorisation is held in the store against a digest of it, the token
sealed under `REBASED_SESSION_KEY` by `src/service/session/sealing.ts`, for as long as token info says the token has
left and at most a day, or until signing out. The service deletes a lapsed one within ten minutes. The
reference names a session and never whose it is.

**Rationing** — what the service lets itself ask the instance, in `src/service/serving/rationing.ts`,
held in memory because the service runs one replica. An answer about a session's token is reused for ten
minutes, and about a token a request presents for a minute, never past the token expiring. Starting a run and
taking a year down ask again. At most four sessions' tokens are asked about at once. A token a request presents
spends a budget per client and one across all. A refusal is remembered for a minute. A sign-in over budget, or a
viewer's 31st Bug run round in a minute, is answered 429.

**Server run** — a gather the service ran itself, in `gatherOnServer` in `src/service/running/gathering.ts`, started
by a signed-in subject for themselves through `POST /runs`, or by an operator through `pnpm store:gather` or
`/operator`. Always as the service account and public-only. A run its subject did not ask for stores its report
unrevealed: no read of the store finds it until the subject asks for that year, or for the run while it goes. It is
written to the store from the moment it is queued, with why it stopped, which only `/operator` reads. While a `429`
holds the account's one pause, from `aPause` in `src/cli/rate_limit.ts`, a run is waiting, and says until when. One still going after `RUNS_AT_MOST_MS` is ended as having run too long.

**Stop reason** — why a gather stopped, as one of `STOP_REASONS` in `src/service/running/stopping.ts` and never the
failure's text, which can name a subject's projects. `reasonFor` in `src/service/running/gathering.ts` reads it off the
failure's causes, `other` where it knows none. A run's row, a metric's label and `Gather ended` carry it.

**Run handle** — all a server run writes and all it reads of the run before it: `RunHandle` beside `gatherOnServer`.
The queue in `src/service/running/queue.ts` hands one that writes nothing once its year is dropped, and nothing but a
finished record set once the service is shutting down; `gatherAsAsked` beside it hands one straight to the store.

**Service** — the routes in `src/service/pages/`, built by `astro.config.service.ts` and rendered per request;
`doc/Service.md` is how one is run. A route comes by an answer through `answerFor`, and by nothing else.

**Home page** — `/`, where a signed-in reader gathers a year or opens one they hold: `SignInCard` in
`src/service/index/`. Reached from "Your years" in `ViewerMenu`, from "Gather another year…" last in a year menu
of the reader's own, and from the no-report page. Signing in passes it by for a reader holding a year. A fork has none.
_Avoid_: landing page, index, dashboard

**Gate** — what stands in front of `/operator`: a signed-in username `REBASED_OPERATORS` lists, then the password
`REBASED_GATE_PASSWORD` sets, given once at `/operator/unlock`. `src/service/operator/operating.ts` admits through it,
and answers anybody else 404. It is not part of who may publish or read.

**Origin check** — what the middleware asks of any request but a GET or HEAD that carries a cookie:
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
`src/service/serving/reports.ts`, the same hour for every year and for a miss. A page's `ETag` is when its report and
every other year held of its subject were gathered, and the process serving it; a reader holding it is answered 304 out
of `stampOf`, which reads no report.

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

# Running the GitLab Rebased service

The service renders a report per request out of a store, rather than publishing files the way a
fork does. **Service** in [`CONTEXT.md`](../CONTEXT.md) says how a route comes by a report; this
says how to run one.

## Getting one running

```sh
cp .env.example .env         # then fill in REBASED_OAUTH_CLIENT_ID, if you want sign-in
docker compose up -d --build # http://localhost:4321/rebased-demo
```

Without `--build`, compose serves the image built last, however old.

Working on the service itself, start the store alone and run the server on the host, which reloads
on a change where the container would have to be rebuilt:

```sh
docker compose up -d postgres
pnpm service:dev
```

The Content-Security-Policy and the other security headers are sent from a build alone, so a page
that breaks them breaks under `pnpm service:build && pnpm service:start` and not under `pnpm service:dev`.

## Environment Variables

Every command here but `pnpm cli:run` and `pnpm fixtures:generate` reads `.env` into its
environment; the first takes `GITLAB_TOKEN` from the shell. A name
the environment already carries wins over the file, which is how the pipeline sets its own and
reads none of it. `pnpm cli:run` and `pnpm fixtures:generate` add the keys a run records (`PUBLIC_GITLAB_*`,
`PUBLIC_LAST_RUN_DATE`) to the same file and leave every other line alone.

| Variable                        | What it names                                                                            |
| ------------------------------- | ---------------------------------------------------------------------------------------- |
| `REBASED_DATABASE_URL`          | The Postgres the store is. Required everywhere but a Runway deployment, which derives it |
| `REBASED_INSTANCE_URL`          | The instance a viewer signs in to, which the application is on                           |
| `REBASED_OAUTH_CLIENT_ID`       | That application's id, which is public — a browser holds no secret                       |
| `REBASED_SESSION_KEY`           | What a session's token is sealed under in the store: see **Signing in**                  |
| `REBASED_DB_PORT`               | Where compose publishes the store. Defaults to `5432`                                    |
| `REBASED_PORT`                  | Where compose publishes the service. Defaults to `4321`                                  |
| `REBASED_GATE_PASSWORD`         | What `/operator` asks an operator for. Unset, no operator                                |
| `REBASED_OPERATORS`             | Usernames that may operate, by commas or spaces. Unset, no operator                      |
| `REBASED_PUBLISH_CHECK`         | `on` asks the instance about each sent report, as the service account. Else, no call     |
| `REBASED_BROWSER_GATHER`        | `on` serves `/gather` and `POST /publish`: see **Gathering in the browser**. Else, 404   |
| `REBASED_SERVICE_ACCOUNT_TOKEN` | The service account's token, on `REBASED_INSTANCE_URL`: see **The service account**      |
| `REBASED_SERVER_RUNS_AT_ONCE`   | How many server runs go at once, on that account's one rate limit. Defaults to `3`       |
| `REBASED_REQUESTS_PER_MINUTE`   | Most requests that account sends in any minute, runs and checks alike. Defaults to `90`  |
| `REBASED_GTM_CONTAINER_ID`      | The Tag Manager container a page loads, under Google's consent defaults. Unset, none     |
| `REBASED_ONETRUST_DOMAIN_ID`    | The OneTrust domain script that asks for that consent. Unset, no tag loads               |
| `REBASED_STATS_TOKEN`           | What `POST /stats` answers to: see **The season's numbers**. Unset, 404                  |
| `GITLAB_TOKEN`                  | The token `cli:run` reads, from the shell only                                           |
| `HOST`, `PORT`                  | What the node adapter listens on. Default `localhost` and `4321`                         |
| `REBASED_METRICS_PORT`          | Where the metrics are served, on `HOST`. Defaults to `9090`                              |

## The store a Runway deployment opens

A Runway workload linked to a managed Postgres is handed
`RUNWAY_PG_USER_POSTGRES_PASSWORD_REBASED` and a `cloud-sql-proxy` sidecar on `localhost:5000`.
Where `REBASED_DATABASE_URL` is unset the store builds its connection string from them, so no
password is written down, and a rotation cannot leave one stale. A set `REBASED_DATABASE_URL` wins.

## Serving a report at a URL

```sh
pnpm fixtures:generate && pnpm store:load   # one report in the store
pnpm store:seed                             # several subjects, over more than one year
pnpm service:dev                            # http://localhost:4321/<username>/<year>
pnpm service:build && pnpm service:start
```

`pnpm store:load` reads `tmp/published/` and, for the run's provenance, the `.env` beside it;
`--year`, `--instanceUrl` and `--gatheredAt` supply what that file lacks, and a load
still missing one fails rather than guessing. It connects to the database directly; `--database`
points it elsewhere.

The store holds public reports only: `pnpm store:load` and `POST /publish` refuse a report carrying
private work, so a CLI run for the store leaves out `--includePrivate`.

An address naming nobody the store holds, or a year it holds none of, is a 404 offering the years
that subject does have. `/<subject>` redirects to the newest, query string and all.

A page previews as its subject's share card, `/<subject>/<year>/rebased.png` on the host it was
asked at, over `https` unless that host is the server's own.

A build compresses every text answer, `br` or `gzip` as the request accepts, and tags a page: a
browser that holds it is answered 304 until the year is gathered again, a year is added or taken
down, or the service restarts. `pnpm service:dev` does neither.

## Sending a report

Served only with `REBASED_BROWSER_GATHER=on`; otherwise `POST /publish` answers 404.

`POST /publish` takes a public report from a signed-in browser, whose session says who sent it: see
**Gathering in the browser** below. The service refuses one over 32 MiB, and with the service
account withheld `REBASED_PUBLISH_CHECK` refuses every one. **Sent report** in
[`CONTEXT.md`](../CONTEXT.md) has what re-validation on arrival cannot tell you.

One report is accepted per account every ten minutes, and another in that time is answered 429.

## Signing in

Register the application on the instance — for GitLab.com, under
[user settings](https://gitlab.com/-/user_settings/applications) — with **confidential turned
off**: the form and the API both default it on, and a public client left confidential is refused at
the token endpoint with `invalid_client`. Its scope is `read_user`, and `read_api` as well only where
a browser gather is switched on. Its one redirect URI is `<origin>/authorised`, so
`http://localhost:4321/authorised` for a checkout. Put the application id in `.env` as
`REBASED_OAUTH_CLIENT_ID`, the instance as `REBASED_INSTANCE_URL`, and as `REBASED_SESSION_KEY` a key
`openssl rand -base64 32` makes. For a Runway deployment the key is a secret in Vault, beside the
service account's token.

To rotate the key, replace it and redeploy: everybody signed in under the old one is signed out, and
their tokens are left to expire at the instance.

`/` is where somebody who knows no username arrives. Signing in there routes them to the newest
report this service holds of theirs; coming back to the card later offers the years their account
holds instead, because that visit is not a sign-in, and each can be taken down from there.

A token presented to `/session` is asked about at most ten times a minute per client and two hundred
across all. The client is the second address from the right in `X-Forwarded-For`, where Runway's
proxy writes it: behind a proxy that does not, a client names its own.

With any of the three unset or unusable, the service serves reports without sign-in and says in its
startup log which variable sign-in needs, or why the one set is unusable.

## The service account

`REBASED_SERVICE_ACCOUNT_TOKEN` is the token of a project service account that is a member of no
group and no project, so it reads only what anybody can. To make one, on the instance in
`REBASED_INSTANCE_URL`, as a Maintainer of any project:

1. `POST /api/v4/projects/:id/service_accounts` creates the account. Invite it nowhere.
2. `POST /api/v4/projects/:id/service_accounts/:user_id/personal_access_tokens` with a `name`,
   `scopes[]=read_api`, `scopes[]=self_rotate` and an `expires_at` gives it a token. `self_rotate` is
   what rotating it takes.

At start the service asks the instance which groups and projects the token is a member of. Where it
is a member of any, the token is unset or refused, or the instance does not answer, the service
account is withheld and `Service started` says why in `service_account_why_not`, and for an instance
that did not answer, what it did instead in `service_account_detail`. Once the token has under 14
days left the service writes `Service account token expiring`, at start or on the day a running
service reaches it.

### Rotating its token

```sh
pnpm token:rotate   # --days 90 by default
```

It rotates `REBASED_SERVICE_ACCOUNT_TOKEN` through the self-rotate API, which revokes the old token
at once, and prints the new one to the terminal it was run in and nowhere else. Without a terminal —
in a pipe, a job, or `docker run` without `-it` — it rotates nothing.

Put the new token where the deployment's environment comes from — for a Runway deployment, the
service's secrets in Vault — and redeploy: a running service read the old one at start.

## Probing the deployment

`/up` opens the store and answers `200`, or `503` where it cannot reach one, which is what the Runway startup and
readiness probes, the compose healthcheck and the pipeline's image smoke test all read. `/live`
answers `200` without the store, for the liveness probe: a store outage takes the replica out of
rotation rather than restarting it.

## Operating the deployment

`/operator` is served only where `REBASED_GATE_PASSWORD` and `REBASED_OPERATORS` are both set, and only to a
signed-in username the second lists: anybody else is answered 404, and 503 where the instance does not say who is
signed in. An operator gives the password once, at `/operator/unlock`, and holds a cookie for `/operator` for a
fortnight. Nothing throttles a guess, so length stands in for a lockout: under 24 characters is refused, and
`/operator` is answered 500 until it has one (`openssl rand -base64 24` makes one). The cookie holds a digest, never
the password.

The page has four parts:

- **Queue runs** puts usernames × years, at most 1000 runs, on the queue `POST /runs` uses, under the same
  `REBASED_SERVER_RUNS_AT_ONCE` and rate limit, behind every subject's own run. A year stored in the last 10 minutes
  is skipped.
- **Team batch** queues 2026 the same way for everyone `team.yml` names, Core Team included, read afresh each time, in
  10 chunks that keep their people. Run and Rerun skip anybody with a 2026 report or a run going, Stop drops the
  chunk's queued runs as `called off` and lets the running ones finish. A `team.yml` that fails, or names fewer than
  2000 usernames, queues nothing.
- **Wipe the store** deletes every row of `reports`, `pages`, `gathers`, `run_sets` and `sessions`, and drops every
  queued and running run, none of which writes anything after. A run asked for during a wipe is queued once it is
  done. Everybody is signed out, and the operator is sent to `/`.
- **Recent runs** are the last 100 in the store, newest first: the username, the year, when each was asked for and
  ended, the record sets it reached, and the `reason` it stopped for.

The log writes `Store wiped`, `Runs queued` and `Team batch` queued, stopped or refused, with counts and no username.

## Metrics

`GET /metrics` on `REBASED_METRICS_PORT`, in Prometheus text format. Both manifests have Runway's
collector scrape it into Mimir, under the service's `type` label.

| Metric                                    | Labels                                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `rebased_http_requests_total`             | `route` template, `method`, `status` class (`2xx`), report `page`                                |
| `rebased_http_request_duration_seconds`   | `route`, `method`, `page`; up to the response's headers                                          |
| `rebased_reports_sent_total`              | `outcome`: `accepted`, or the reason it was refused                                              |
| `rebased_gathers_started_total`           | `where`: `server` or `browser`                                                                   |
| `rebased_gathers_total`                   | `where`; `outcome`: `stored`, `gathered` in a browser, `stopped`, `dropped`; `reason` if stopped |
| `rebased_gather_duration_seconds`         | `where`; a gather that stored or gathered its report                                             |
| `rebased_gather_requests_total`           | `processor`; each request as it is sent, a `429`'s resend included                               |
| `rebased_gather_retries_total`            | `processor`; a request sent again after the instance failed it                                   |
| `rebased_gather_processor_failures_total` | `processor`                                                                                      |
| `rebased_gather_rate_limited_total`       | None: every `429`, each pausing every run, charged to no processor                               |
| `rebased_gather_paced_seconds_total`      | `processor`; seconds the account's ceiling held its runs back                                    |
| `rebased_gather_processor_seconds_total`  | `processor`; wall seconds, pacing and retries included                                           |
| `rebased_server_runs`                     | `state`: `queued` or `running`, now                                                              |

Every gather outcome and reason, processor and run state is scraped at 0 from an instance's start, so
`increase()` counts its first run. `STOP_REASONS` is in `src/shared/gatherEndings.ts`. The counts by
`processor` are a server run's. Those of `pnpm store:gather`, a process of its own that nothing scrapes,
never reach Mimir.

[`doc/grafana/rebased.dashboard.json`](grafana/rebased.dashboard.json) is a dashboard of them for
dashboards.gitlab.net, which only team members can open. To import it: Dashboards → New → Import, paste
the file, choose the **Playground** folder and `Mimir - Runway` as the datasource. Keep its `protected`
tag, because Playground deletes a dashboard without it a week after its last edit.

## The season's numbers

`POST /stats` answers the store's counts per season and day to `Authorization: Bearer $REBASED_STATS_TOKEN`,
24 characters or more and kept in Vault. The body is
`{"team": [], "forks": []}` of usernames, either list optional: who published in a season is split into `team`
and `community`, and counted in `onBothPaths` where `forks` names them too. `publishRate` is published of signed
in. No username is answered.

```sh
pnpm season:report --dry-run   # to this terminal
pnpm season:report             # a comment on team-task#1051
```

It posts as whoever `REBASED_REPORT_TOKEN` is: pages published on the service, on fork sites and on both, `/stats`'s
numbers, GA4 sessions and share clicks on `REBASED_SERVICE_URL`'s host where it is read, and a JSON snapshot of it
all, naming nobody. Its Δ week is against the last comment on 1051 that starts `<!-- rebased-season-report -->`, as
each of its own does. A fork counts when its public site's title is its owner's for the season. A fork owner ending
`-ext` or a bot is not community, which the service's split cannot tell. The canonical project runs it on a pipeline
schedule, `0 7 * 12,1 1` and once after January, that runs nothing else.

| Variable                                              | What it names                                                                                                                                       |
| ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `REBASED_SERVICE_URL`                                 | The service to ask, with `REBASED_STATS_TOKEN`                                                                                                      |
| `REBASED_REPORT_TOKEN`                                | A personal access token, `api`, expiring after the season: it walks the forks and posts the comment                                                 |
| `REBASED_GA4_PROPERTY`                                | The GA4 property, `561964069`. Unset, GA4 is not read                                                                                               |
| `REBASED_GCP_PROVIDER`, `REBASED_GCP_SERVICE_ACCOUNT` | In CI: the workload identity provider, `projects/<n>/locations/global/workloadIdentityPools/…`, and the service account with Viewer on the property |
| `REBASED_GA4_TOKEN`, `GOOGLE_CLOUD_QUOTA_PROJECT`     | Locally instead: `gcloud auth application-default print-access-token`, and a project with the Analytics Data API on                                 |

## Gathering in the browser

Served only with `REBASED_BROWSER_GATHER=on`, for bursts the server run queue cannot absorb: `/`
offers it while a run of this year waits in the queue. Otherwise `/gather` answers 404.

`/gather` runs the same gather the command line runs without `--includePrivate`, in the tab, on a `read_api`
grant the tab asks for apart from signing in, and which signing out revokes. None of these is a defect:

- The first request of a run is a `400` in the console. A run reads what class of token it holds by
  asking `/api/v4/personal_access_tokens/self` first, and an OAuth token is not one — the refusal is
  how the run learns to ask Doorkeeper instead, and `[Capabilities] Every field the report uses is
available` a moment later is the answer.
- A run is charged to nobody — see **Call scope** in [`CONTEXT.md`](../CONTEXT.md).
- The lifetime the instance issued can be shorter than a run. The request after it passes is refused
  in the page rather than sent, the run stops there, and what had arrived is kept.

A whole run offers to publish itself, and the card then links to the page it is served at. A run
that stopped short offers nothing — the service takes every record set or none.

The tab tells `POST /gathered` that a run started and how it ended, and the service counts it under
`where="browser"`. Started less ended is the tabs closed before the end.

## Gathering on the server

The same core again, public-only and as the service account, started one of two ways:

- A signed-in subject picks any year of theirs on `/`, from their account's creation on, and asks
  through `POST /runs`. A year they already have is gathered again, replacing it.
- An operator gathers anybody's: `pnpm store:gather -u <username> -y <year>`, or on `/operator`.
  Nobody, its subject included, sees that report until they ask for its year, which shows it at once.

No run gathers a year before 2025, and `POST /publish` takes none; a year held from before it is still served.

All read `REBASED_SERVICE_ACCOUNT_TOKEN` alone. Where the service account is withheld, `POST /runs`
answers that runs are unavailable, which `/` shows, and `pnpm store:gather` stops before reading
anything.

A run writes the report straight into the store the routes answer out of, and itself down beside
it from the moment it is queued. Every run and publish check spends the service account's one rate
limit, paced together under `REBASED_REQUESTS_PER_MINUTE`, and a `429` to any run pauses them all for its `Retry-After`,
else until its `RateLimit-ResetTime`, else until the next minute, and `/` shows until when. A run
that would wait longer than an hour stops instead, and one still going after two hours is recorded
as having run too long.

Asking for a year already queued or running hands back that run, and asking within 10 minutes of a
run that stored a report they could see is answered `429`. A run unfinished at shutdown is recorded as stopped, and one whose
instance went quiet for 3 minutes is recorded as stopped by the next; either is queued again within
a minute of the service being back. A stopped run's finished record sets are kept for 24 hours, and
the next run of that subject and year gathers only the rest.

## What the service writes down about a person

A session is deleted when its viewer signs out, and otherwise within ten minutes of its lifetime
running out, whether anybody signs in or not. A service that was down then deletes it within ten
minutes of starting. Runs and their record sets go as the table says, a run within an hour of its
time being up.

A signed-in subject takes down one of their years on `/`. A run of that year still queued or going
is dropped, its report, its visits and the runs and record sets under their current username are
deleted together, and its address becomes a 404. A shared cache may serve the page for up to an hour
after that. A report of an account GitLab no longer has stays until it is deleted by hand. A wipe on
`/operator` deletes every row of every table but the two season ones, `daily_counts` and `bug_run_board`.

| Where                      | What                                                                                                                                                                                                                                                                                                                            | For how long                                                                                           |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| The store, `reports`       | A subject's public published files, their account id and username, the instance, and when it was read                                                                                                                                                                                                                           | Until its subject takes the year down, or a later gather of it replaces it                             |
| The store, `pages`         | Each page's data, computed from a report when it is stored, and the version of the code that computed it                                                                                                                                                                                                                        | As long as its report                                                                                  |
| The store, `gathers`       | A server run, from when it is queued: the username it was asked for, the year, the instance, when it was asked for and ended, why it stopped, and the account id of the subject who asked for it, none for an operator's                                                                                                        | Until its subject takes the year down, or 30 days after the run ended, or started where it never ended |
| The store, `run_sets`      | The record sets a server run finished, by username and year                                                                                                                                                                                                                                                                     | Until the report is stored, or past 24 hours until the next server run                                 |
| The store, `sessions`      | A signed-in viewer's token, sealed under `REBASED_SESSION_KEY`, and when it expires, against a digest of the reference their cookie holds. No username                                                                                                                                                                          | Until they sign out, or ten minutes past the lifetime issued, at most a day                            |
| The store, `season_people` | An account id per season, and when it first signed in, started a gather and published. A season runs from February to the end of January                                                                                                                                                                                        | Until they take a year down, or 30 days after the season, when it is folded into `season_counts`       |
| The store, `season_counts` | Per season, how many signed in, started and published, and how many years were taken down. No account                                                                                                                                                                                                                           | As long as the store                                                                                   |
| The store, `page_visits`   | Visits by others to a subject's year, per day and where from: an agreed `utm_source` or `unrecognised`, the linking site's class, or `none`. No username or referrer                                                                                                                                                            | As long as its report, across a later gather of it                                                     |
| The store, `daily_counts`  | Per day, preview fetches by platform, other bots, and subjects visiting their own pages. Nobody named                                                                                                                                                                                                                           | For good, through a wipe too                                                                           |
| The store, `bug_run_board` | A signed-in account's best Bug run score: its account id, its username when it scored it, when, and the archetype of its newest revealed year                                                                                                                                                                                   | For good, through a wipe or a take-down of its year too                                                |
| The log                    | Events: a failed request's method, route pattern and status; a report accepted, refused or taken down; a Bug run best kept, by score, or a round refused; a gather ended, by run id, and why a stopped one stopped. No username, no query string, and no identifier a gather read                                               | As long as Cloud Logging and Runway's pipeline keep it, which nothing here sets                        |
| The viewer's own browser   | A reference to a session, in a cookie; a gather grant, in the tab that asked for it; a gather run, in IndexedDB; that the viewer reached a subject's card in a year, in `localStorage`; `?traffic_type=internal`, in the tab it opened                                                                                          | The lifetime the instance issued; until the tab closes; until the browser clears them                  |
| Google, through the tags   | Via `analytics.gitlab.com`: a page by route and year, `/:subject/2025`, `utm_` and ad click parameters, the linking site. With consent, cookies `_ga`, `_ga_<id>`, `OptanonConsent`, `OptanonAlertBoxClosed`, else none                                                                                                         | As long as the GA4 property keeps it, which Digital Experience sets                                    |
| Google, through the tags   | The same way: a sign-in clicked, a card shared and how, a story started and from where, its card reached by playing, the dashboard opened from the menu or the card, a year taken down, an invitation followed and where, a contributor link followed. `traffic_type: internal` from a tab opened with `?traffic_type=internal` | As long as the GA4 property keeps it, which Digital Experience sets                                    |

A log line's `correlation_id` is the request's `X-Request-ID` where one arrived. `pnpm store:gather`
names its run by id, and the `gathers` row says whose it was.

## Running from a container

```sh
docker build -t rebased .
docker run -p 4321:4321 -e REBASED_DATABASE_URL rebased
```

That is the address a checkout serves on, with an empty store behind it: every report address is a
404 until a report reaches one. A `localhost` in that connection string is the container's own, so
name the host the database is on.

A gather straight into the store keeps its report from every reader until its subject asks for
that year on `/`:

```sh
docker run --rm -e REBASED_DATABASE_URL -e REBASED_INSTANCE_URL -e REBASED_SERVICE_ACCOUNT_TOKEN rebased pnpm store:gather -u <username>
```

`pnpm cli:run` and `pnpm store:load` run the same way. `cli:run` writes to
`/app/tmp/published` and `/app/.env`, which go with the container, so chain the commands in one.
Sign-in needs `REBASED_OAUTH_CLIENT_ID` and `REBASED_SESSION_KEY` passed as well; the image sets
neither.

The canonical pipeline builds the image, checks it answers a request, and on the default branch
publishes `registry.gitlab.com/gitlab-org/gitlab-rebased:latest`. A fork builds none.

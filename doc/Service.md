# Running the GitLab Rebased service

The service renders a report per request out of a store, rather than publishing files the way a
fork does. **Service** in [`CONTEXT.md`](../CONTEXT.md) says how a route comes by a report; this
says how to run one.

## Getting one running

```sh
cp .env.example .env         # then fill in REBASED_OAUTH_CLIENT_ID, if you want sign-in
docker compose up -d --build # http://localhost:4321/rebased-demo/2026
```

`--build` because the image is pinned by name: without it `docker compose up` serves whatever was
built last, however far the source has moved since.

Working on the service itself, start the store alone and run the server on the host, which reloads
on a change where the container would have to be rebuilt:

```sh
docker compose up -d postgres
pnpm service:dev
```

## Environment Variables

Every command here reads `.env` into its environment. A name
the environment already carries wins over the file, which is how the pipeline sets its own and
reads none of it. `pnpm cli:run` and `pnpm fixtures:generate` add their `PUBLIC_GITLAB_*` keys to
the same file and leave every other line alone.

| Variable                      | What it names                                                                            |
| ----------------------------- | ---------------------------------------------------------------------------------------- |
| `REBASED_DATABASE_URL`        | The Postgres the store is. Required everywhere but a Runway deployment, which derives it |
| `REBASED_INSTANCE_URL`        | The instance a viewer signs in to, which the application is on                           |
| `REBASED_OAUTH_CLIENT_ID`     | That application's id, which is public — a browser holds no secret                       |
| `REBASED_DB_PORT`             | Where compose publishes the store. Defaults to `5432`                                    |
| `REBASED_GATE_PASSWORD`       | Locks every route behind it, so a deployment is not open. Unset, no gate                 |
| `GITLAB_TOKEN`                | The operator's token, for `pnpm store:gather` and `pnpm cli:run`                         |
| `HOST`, `PORT`                | What the node adapter listens on. Default `localhost` and `4321`                         |
| `REBASED_METRICS_PORT`        | Where the metrics are served, on `HOST`. Defaults to `9090`                              |
| `REBASED_OBSERVABILITY_TOKEN` | The ingest token traces are sent with. Unset, none are sent                              |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | Where they are sent, over OTLP `http/protobuf`                                           |

## The store a Runway deployment opens

A Runway workload linked to a managed Postgres is handed
`RUNWAY_PG_USER_POSTGRES_PASSWORD_REBASED` and a `cloud-sql-proxy` sidecar listening on
`localhost:5000`, so it already holds everything a connection string is made of. Where
`REBASED_DATABASE_URL` is unset the store builds one from them, and no password is written down
anywhere: not in the repository, and not by hand into Vault, where a rotation would leave it stale.

`REBASED_DATABASE_URL` still wins where it is set, which is how a checkout, compose and the pipeline
all name a store of their own.

## Serving a report at a URL

```sh
pnpm fixtures:generate && pnpm store:load   # one report in the store
pnpm store:seed                             # several subjects, over more than one year
pnpm service:dev                            # http://localhost:4321/<username>/<year>
pnpm service:build && pnpm service:start
```

`pnpm store:load` reads `tmp/published/` and the `.env` the run wrote beside it, so the instance it
read, the hour it read at and whose token it held reach the row that carries them; `--year`,
`--instanceUrl`, `--gatheredAt` and `--tokenOwner` say so where that file does not, and a load with
none of them said fails rather than guessing. It connects to the store directly, so it runs wherever
the database is reachable from rather than beside it; `--database` points one load somewhere else.

An address naming nobody the store holds, or a year it holds none of, is a 404 offering the years
that subject does have. `/<subject>` redirects to the newest.

## Sending a report

`POST /publish` is how a report reaches the store from somewhere else, and the only way that is not
a command run beside the file:

```sh
pnpm report:publish -s https://rebased.example.org   # tmp/published/, with GITLAB_TOKEN
```

It sends what the CLI last wrote, having put it through the published schemas first so a report the
service would refuse fails locally with the same message. `--year` and `--instanceUrl` say what the
`.env` beside the report does not; nothing else about the run travels, because the service records
the rest itself. **Sent report** in [`CONTEXT.md`](../CONTEXT.md) has what re-validation on arrival
cannot tell you.

The other sender is a browser: see **Gathering in the browser** below.

## Signing in

Register the application on the instance — for GitLab.com, under
[user settings](https://gitlab.com/-/user_settings/applications) — with **confidential turned
off**: the form and the API both default it on, and a public client left confidential is refused at
the token endpoint with `invalid_client`, which the failure the page shows quotes. Its scope is
`read_api` and its one redirect URI is `<origin>/authorised`, so `http://localhost:4321/authorised`
for a checkout. Put the application id in `.env` as `REBASED_OAUTH_CLIENT_ID` and the instance as
`REBASED_INSTANCE_URL`.

`/` is where somebody who knows no username arrives. Signing in there routes them to the newest
report this service holds of theirs; coming back to the card later offers the years instead,
because that visit is not a sign-in.

Either variable unset is a service that serves reports and offers no sign-in, and it says which
two to set in the server log at startup. So is one set to an address no endpoint can be hung off.
Both are named in the log rather than in a response, because reports are served whether or not
anyone can sign in, and a reader who cannot is owed no variable name.

## Gating the deployment

`REBASED_GATE_PASSWORD` locks every route behind a password, with a form at `/unlock`. Unset, there
is no gate, which is what a checkout and a fork want. Nothing throttles a guess at it, so its
length is what stands in for a lockout: fewer than 24 characters is refused outright, and the
service answers nothing until it is given one. `openssl rand -base64 24`. The cookie it sets carries a digest of the
password and never the password, and where a reader was headed is resolved against this origin, so
an unlock cannot be aimed off the site.

`/up` and `/live` are outside the gate, a probe having nobody to enter a password. `/up` opens the
store and answers `200`, or `503` where it cannot reach one, which is what the Runway startup and
readiness probes, the compose healthcheck and the pipeline's image smoke test all read. `/live`
answers `200` without the store, for the liveness probe: a store outage takes the instance out of
rotation rather than restarting it.

## Metrics

`GET /metrics` on `REBASED_METRICS_PORT`, in Prometheus text format. Both manifests have Runway's
collector scrape it into Mimir, under the service's `type` label. The port serves nothing else, and
no label names a subject or a path.

| Metric                                    | Labels                                                         |
| ----------------------------------------- | -------------------------------------------------------------- |
| `rebased_http_requests_total`             | `route` template, `method`, `status` class (`2xx`)             |
| `rebased_http_request_duration_seconds`   | `route`, `method`; up to the response's headers                |
| `rebased_reports_sent_total`              | `outcome`: `accepted`, or the reason it was refused            |
| `rebased_gathers_total`                   | `outcome`: `stored` or `stopped`                               |
| `rebased_gather_requests_total`           | `processor`; every attempt, as the census charges it           |
| `rebased_gather_retries_total`            | `processor`; a request sent again after the instance failed it |
| `rebased_gather_processor_failures_total` | `processor`                                                    |

The `rebased_gather*` counts are a server run's. `pnpm store:gather` is a process of its own that
nothing scrapes, so they reach Mimir once gathers run inside the service, which is #193.

## Traces

Where `REBASED_OBSERVABILITY_TOKEN` is set, the service and `pnpm store:gather` send OpenTelemetry
traces to `OTEL_EXPORTER_OTLP_ENDPOINT`, the token as a bearer. Both Runway environments name
`gitlab-org`'s GitLab Observability endpoint, and Vault holds each one's token.

- A request is a span, named by route template and method, with its status.
- A server gather is a trace: the run and its outcome, a span per processor, and a span per request
  it sent the instance, with the status it failed with and how often it had been sent before.

A span also carries its name, kind and timings, and the resource `service.name`,
`deployment.environment.name` and the SDK's `telemetry.sdk.*`. Nothing else: no username, id, path,
query string, URL, project path, SQL or failure message, and nothing about the process or host, as
`pnpm store:gather`'s arguments name its subject. The stock HTTP and `pg`
instrumentations record paths and statements, so neither is loaded.

Every Developer of `gitlab-org` reads all of it. It is stored in AWS `us-east-1` with no way to
delete it. An export the endpoint refuses is logged once, as `Traces not exported`.

Both manifests set `request_based_billing: false`, because a CPU throttled between requests runs no
batch timer: spans from a quiet period would wait for the next request.

## Gathering in the browser

`/gather` runs the same gather the command line runs, in the tab, with what the signed-in person
authorised. Only the tab that signed in holds that, so another tab offers to sign in again. Four
things follow from where it runs, and none of them is a defect:

- The first request of a run is a `400` in the console. A run reads what class of token it holds by
  asking `/api/v4/personal_access_tokens/self` first, and an OAuth token is not one — the refusal is
  how the run learns to ask Doorkeeper instead, and `[Capabilities] Every field the report uses is
available` a moment later is the answer.
- The chain is not ordered by cost. The network graph alone is most of a run and it runs second to
  last, so the merge-request and issue counts land early and the graph lands at the end.
- A run is charged to nobody — see **Call scope** in [`CONTEXT.md`](../CONTEXT.md).
- The lifetime the instance issued can be shorter than a run. The request after it passes is refused
  in the page rather than sent, the run stops there, and what had arrived is kept.

A whole run offers to publish itself, and the card then links to the page it is served at. A run
that stopped short offers nothing — the service takes every record set or none.

## Gathering on the server

The same core again, started by a command instead of by a tab, with a token the operator has rather
than one a viewer granted:

```sh
GITLAB_TOKEN=… pnpm store:gather -u <username> -i https://gitlab.com -y <year>
```

It writes the report straight into the store the routes answer out of, and the run itself down
beside it. `--publicOnly` reads the subject's public work alone, with a token that need not be
theirs, and the row says which kind it held.

Nobody is waiting on one of these. Throttles are per user and per address, so a deployment can have
few in flight at once; the path this is really for is batch precompute, which is #193.

## What the service writes down about a person

A session ends when its viewer signs out or its lifetime runs out. Nothing else below expires on
its own, and nothing but a hand-written `DELETE` removes one of its rows: the retention is agreed
in #175 and enforced in #190.

| Where                    | What                                                                                                                                                                                | For how long                                                                        |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| The store, `reports`     | A subject's published files, their account id and username, the instance, when it was read, and whether the token was theirs                                                        | Until a later gather of the same year replaces it                                   |
| The store, `gathers`     | A server run: the username it was asked for, the year, the instance, when it started and ended, and why it stopped                                                                  | For good                                                                            |
| The store, `sessions`    | A signed-in viewer's token and when it expires, against a random reference. No username                                                                                             | Until the lifetime the instance issued, or until they sign out                      |
| The log                  | Events: a failed request's method, route pattern and status; a report accepted or refused; a gather ended, by run id. No username, no query string, and no identifier a gather read | As long as Cloud Logging and Runway's pipeline keep it, which nothing here sets     |
| GitLab Observability     | Traces: route patterns, processors, statuses, retry counts and timings. No username, path, query string or identifier                                                               | As long as GitLab Observability keeps it, which nothing here sets or can shorten    |
| The viewer's own browser | A reference to a session, in a cookie; the token, in the tab that signed in; a gather run in the tab, in IndexedDB                                                                  | The lifetime the instance issued; until the tab closes; until the browser clears it |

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

The shortest way to a report being served is a gather straight into the store:

```sh
docker run --rm -e REBASED_DATABASE_URL -e GITLAB_TOKEN rebased pnpm store:gather -u <username> -i https://gitlab.com
```

`pnpm cli:run`, `pnpm store:load` and `pnpm report:publish` run the same way. What `cli:run` writes
outlives nothing, though: the report lands under `/app/tmp/published`, and the `.env` the other two
read its provenance from lands in `/app` beside it. Chain them in one container rather than passing
files between two. Sign-in needs the two variables above passed as well; the image sets neither.

The canonical pipeline builds the image and proves it answers a request; a fork does not, a
container being additive to fork-and-run rather than part of it. Its default branch publishes
`registry.gitlab.com/gitlab-org/gitlab-rebased:latest`, so a colleague can pull one instead of
building it.

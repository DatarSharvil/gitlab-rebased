# Running the GitLab Rebased service

The service renders a report per request out of a store, rather than publishing files the way a
fork does. **Service** in [`CONTEXT.md`](../CONTEXT.md) says how a route comes by a report; this
says how to run one.

## Environment Variables

None is required. A service with none set serves reports out of `tmp/reports.db` and offers no
sign-in.

| Variable                  | What it names                                                      |
| ------------------------- | ------------------------------------------------------------------ |
| `REBASED_INSTANCE_URL`    | The instance a viewer signs in to, which the application is on     |
| `REBASED_OAUTH_CLIENT_ID` | That application's id, which is public — a browser holds no secret |
| `REBASED_DATABASE`        | Where the store is. Defaults to `tmp/reports.db`                   |
| `GITLAB_TOKEN`            | The operator's token, for `pnpm store:gather` alone                |
| `HOST`, `PORT`            | What the node adapter listens on. Default `localhost` and `4321`   |

The two `REBASED_OAUTH`/`REBASED_INSTANCE` variables are read off the process environment, so
`.env` does not carry them: Astro loads that file into `import.meta.env`, and a page rendering per
request reads neither from there. Export them on the command that starts the service. Put them in
`.env` and the page offers no sign-in and says nothing about why.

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
none of them said fails rather than guessing. It opens the database directly, so it runs where the
file is.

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

Register the application on the instance with **confidential turned off** — the form and the API
both default it on, and a public client left confidential is refused at the token endpoint with
`invalid_client`, which the failure the page shows quotes. Its one redirect URI is
`<origin>/authorised`. The exchange needs `crypto.subtle`, so it runs over HTTPS or on localhost
and nowhere else.

`/` is where somebody who knows no username arrives. Signing in there routes them to the newest
report this service holds of theirs; coming back to the card later offers the years instead,
because that visit is not a sign-in.

Either variable unset is a service that serves reports and offers no sign-in. So is one set to an
address no endpoint can be hung off — that is a mistake, and it is named in the server log rather
than in a response, because reports are served whether or not anyone can sign in.

## Gathering in the browser

`/gather` runs the same gather the command line runs, in the tab, with what the signed-in person
authorised. Four things follow from where it runs, and none of them is a defect:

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

## Running from a container

`Dockerfile` builds the service and every command above into one image, which needs nothing on the
machine but a container runtime.

```sh
docker build -t rebased .
docker run -p 4321:4321 -v rebased-data:/data rebased
```

That is the address a checkout serves on, with an empty store behind it: every report address is a
404 until a report reaches one. The store is `/data/reports.db`, on a volume because a container's
own filesystem does not outlive it.

The shortest way to a report being served is a gather straight into the store:

```sh
docker run --rm -v rebased-data:/data -e GITLAB_TOKEN rebased pnpm store:gather -u <username> -i https://gitlab.com
```

`pnpm cli:run`, `pnpm store:load` and `pnpm report:publish` run the same way. What `cli:run` writes
is on no volume, though: the report lands under `/app/tmp/published`, and the `.env` the other two
read its provenance from lands in `/app` beside it. Chain them in one container rather than passing
files between two. Sign-in needs the two variables above passed as well; the image sets neither.

The canonical pipeline builds the image and proves it answers a request; a fork does not, a
container being additive to fork-and-run rather than part of it. Its default branch publishes
`registry.gitlab.com/gitlab-org/gitlab-rebased:latest`, so a colleague can pull one instead of
building it.

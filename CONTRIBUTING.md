# Contributing to GitLab Rebased

## Developer Certificate of Origin and License

By contributing to GitLab Inc., you accept and agree to the following terms and
conditions for your present and future contributions submitted to GitLab Inc.
Except for the license granted herein to GitLab Inc. and recipients of software
distributed by GitLab Inc., you reserve all right, title, and interest in and to
your Contributions.

All contributions are subject to the
[Developer Certificate of Origin and License](https://docs.gitlab.com/legal/developer_certificate_of_origin/).

_This notice should stay as the first item in the CONTRIBUTING.md file._

## Code of conduct

As contributors and maintainers of this project, we pledge to respect all people
who contribute through reporting issues, posting feature requests, updating
documentation, submitting pull requests or patches, and other activities.

We are committed to making participation in this project a harassment-free
experience for everyone, regardless of level of experience, gender, gender
identity and expression, sexual orientation, disability, personal appearance,
body size, race, ethnicity, age, or religion.

Examples of unacceptable behavior by participants include the use of sexual
language or imagery, derogatory comments or personal attacks, trolling, public
or private harassment, insults, or other unprofessional conduct.

Project maintainers have the right and responsibility to remove, edit, or reject
comments, commits, code, wiki edits, issues, and other contributions that are
not aligned to this Code of Conduct. Project maintainers who do not follow the
Code of Conduct may be removed from the project team.

This code of conduct applies both within project spaces and in public spaces
when an individual is representing the project or its community.

Instances of abusive, harassing, or otherwise unacceptable behavior can be
reported by emailing <contact@gitlab.com>.

This Code of Conduct is adapted from the [Contributor Covenant](https://contributor-covenant.org), version 1.1.0,
available at [https://contributor-covenant.org/version/1/1/0/](https://contributor-covenant.org/version/1/1/0/).

## Reporting a security issue

**Do not open a public issue for a security vulnerability**: a defect here can publish private
GitLab data. Use [GitLab's responsible disclosure process](https://about.gitlab.com/security/disclosure/).

## Getting set up

Node is pinned in `mise.toml`, pnpm by `packageManager` in `package.json`, and
[mise](https://mise.jdx.dev/) reads both. pnpm refuses to run at any other version, so match
them by hand if you do not use mise.

```sh
mise trust && mise install
pnpm install
```

Storybook and the homepage need nothing more: see [Previewing a change](#previewing-a-change).
Docker is only for the service and its tests:

```sh
cp .env.example .env && docker compose up -d --build
```

`.env` configures everything; `pnpm cli:run` takes `GITLAB_TOKEN` from the shell only.
`docker compose` brings up the store, the service and demo reports — see
[Service.md § Getting one running](doc/Service.md#getting-one-running). Only the store is needed
for the tests and for `pnpm service:dev`, so `docker compose up -d postgres` is enough to work on
the service.

To generate your own data, export a GitLab access token with `read_api` as `GITLAB_TOKEN`.

```sh
pnpm cli:run -u <your-username> -y <year>   # writes JSON into tmp/published/
pnpm astro:dev                              # serve the site from that JSON
```

For everything except changing the ETL itself, generated fixtures are enough and need no
token:

```sh
pnpm fixtures:generate                      # writes the same JSON into tmp/published/, plus a matching .env
pnpm fixtures:generate --includePrivate     # the same, with private work, as GITLAB_PRIVATE_WORK=true
pnpm fixtures:generate --force              # the same over a report it did not write, which it otherwise refuses
pnpm astro:dev
```

### Previewing a change

On a merge request, **Storybook and sample site** opens its build: `tmp/storybook/index.html` is
Storybook, `public/index.html` the homepage with sample data. Nothing to install.

Locally, no Docker and no token:

```sh
pnpm storybook                              # Storybook, on http://localhost:6006
pnpm fixtures:generate && pnpm astro:dev    # the homepage with sample data, on http://localhost:4321
pnpm visual:compare                         # before and after, against main
```

Storybook always draws the sample year. `visual:compare` keeps each difference's images under
`tmp/visual-compare/results/`, and needs `pnpm exec playwright install chromium` once.

## Before you open a merge request

```sh
pnpm verify
```

`pnpm verify` runs every gate in order; `scripts/verify.ts` lists them. `AGENTS.md`
§ Verifying has the loop commands.

`pnpm test` and `pnpm test:smoke` need the store that `cp .env.example .env && docker compose up -d`
gets you — see [Service.md § Getting one running](doc/Service.md#getting-one-running). `pnpm test`
takes a schema of its own inside it and drops it again; `pnpm test:smoke` seeds the store itself and
needs `pnpm astro:build && pnpm service:build` first. It serves on 4321, so stop the service first
with `docker compose stop rebased`, and it needs its browser once: `pnpm exec playwright install chromium`.

To see a change to how a page looks, `pnpm storybook` shows each level of the homepage run, the
run whole, and each Rebased and service component in its states, light and dark, and
`pnpm service:gallery` shows each service page in every state it can be in, light and dark:
signed out and in, each step of a run, the unlock and operator pages' outcomes, a missing report.
It answers the pages' own requests, so it needs only the store and `pnpm service:build`, and leaves
port 4321 free. Open `tmp/service-gallery/index.html` to look through them, and run it on main as
well to compare.

## Working on data handling

Most of this codebase decides what is safe to publish. If your change touches a path
under `[Data handling]` in [CODEOWNERS](CODEOWNERS), writes anything into
`tmp/published/`, or renders what one of them produces, read this first. That section
is the list, and a new processor belongs in it. A new module that decides whether a
record may be published goes in `src/cli/publishability/`, which the section covers
whole.

The core invariant:

> **Nothing the user cannot already see publicly may appear in the published output.**

Getting a visibility verdict wrong produces no visible bug: it silently publishes private
data to a public website.

Concretely, when adding or changing a processor:

- Take the `isPrivate` of the verdict the processor's `classifier` returns; `classify()` in
  `src/cli/publishability/privacy.ts` owns the check order. A raw `visibility` field may narrow that answer
  afterwards, as `bucket()` does, but it may never stand in
  for it. `src/rules/verdicts_and_logs.test.ts` counts every site that reads one, so a new read
  fails the suite until it is ruled on.
- Declare how the kind buckets — its fields, its facts, the values of each side — and hand that to
  `bucket()` in `src/cli/publishability/buckets.ts`, which runs the two tests in the one order
  and returns the redaction log for the caller to report. A processor that buckets by hand
  states that order a second time.
- A record's linked objects — epics, blocking issues — need their own verdict.
  Inheriting the parent's is not sufficient.
- Fail closed. If visibility cannot be determined, treat the record as private.
- Never log a private project path, group path, or issue title outside `logger.safe()`. Wrap an
  identifier a failure has to name in `logger.ref()`. `src/rules/verdicts_and_logs.test.ts` scans
  for both.

On the reading end, a page takes `tmp/published/*.json` from `readPublishedData` in
`src/cli/published_data.ts`, which parses each file against the schema the CLI wrote
it from. Importing one instead types it from the bytes on disk, and
`src/rules/published_data_imports.test.ts` fails on that.

A route under `src/service/` takes its **page data** from `pageFor` on `theReports()` in
`src/service/serving/reports.ts` instead, which finds it in the store, and computes it from the
stored report where it has to — see **Store** in [CONTEXT.md](CONTEXT.md). That report goes
through the same `readPublishedData`, handed a `PublishedSource` over the stored report, so there
is one reader of what may be published.

### The reference run

`src/cli/reference/expected/` holds, committed, the output of a run against the synthetic GitLab
the test double answers for. `pnpm reference:capture` rewrites those files, so a change to what is
published arrives as a diff — review it as published data, because it is what a real run would put
on a public site. `pnpm test` fails where a run publishes anything but these files, byte for byte,
and where a run against a double that times out publishes anything else.

The world that run is driven through is calibrated: every volume in
`src/cli/testing/world.ts` — merge requests per project, pipelines per merge request, jobs
per pipeline, notes per issue — was measured off one recording of a real account,
and each is quoted where it is declared. Changing one changes the output and the cost
together, so it is a recalibration rather than a tweak: say which measurement it replaces.

What that run costs is pinned the same way. `src/cli/reference/census.json` holds the API
requests it made, per operation within each processor and in total, and the suite fails on
any difference — a fall as well as a rise, so a saving is banked by the change that won it.
The same `pnpm reference:capture` rewrites the census. Spending more is allowed; say in the
merge request what the extra requests buy.

That command and `pnpm reference:report`, which writes nothing, both report what the run
cost: API requests per processor and per operation, those repeated after a 429, and how busy
the concurrency limiter was.

### The data interface map

[`doc/generated/DataInterfaceMap.md`](doc/generated/DataInterfaceMap.md) is one row per published field: which
bucket carries it, how it is fetched, what class of cost that is, which projection takes it
to a page and which island renders it; grouped by island at the bottom, it is what each chart
costs to fill.

It is generated — `pnpm map:generate` — and committed, and `pnpm test` fails when it and the
code disagree, so a merge request that adds a field carries that field's cost in its diff.

Two of its columns are declared rather than derived. `src/cli/interface_map/fetching.ts` says
how each field is fetched and what that costs, and which fields exist only for a later
processor or the publish check to read back. The suite holds that declaration to the schemas in both
directions, so it can be out of date about how a field is fetched but never about which
fields there are — if you add one, say where it comes from there.

## Style

[Biome](https://biomejs.dev/) formats everything and lints the code, and eslint-plugin-vue lints Vue
templates — `pnpm lint:fix` runs both. Don't hand-format.

Names in code, tests and copy use [CONTEXT.md](CONTEXT.md)'s words, never the ones its entries
list under _Avoid_.

An import that crosses between the parts of `src/` — the CLI, the web app, the service, the
shared modules and the rules — names its target `~/…`, so moving the file that holds it changes
nothing. One to a neighbour in the same part stays relative.

## Commits and merge requests

A commit message says why, not only what; review goes commit by commit. Open the merge request
against `main`, linking the issue it addresses; drafts are welcome.

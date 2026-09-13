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

## About this project

GitLab Rebased generates a personal "year in review" from your GitLab activity.

It has three parts:

| Part     | Location         | What it does                                                                                    |
| -------- | ---------------- | ----------------------------------------------------------------------------------------------- |
| CLI      | `src/cli/`       | Node.js tool that fetches your activity from the GitLab API and writes JSON to `tmp/published/` |
| Web app  | `src/web/`       | Astro static site with Vue islands, rendered from that JSON                                     |
| Pipeline | `.gitlab-ci.yml` | Runs the CLI, builds the site, publishes to GitLab Pages                                        |

## Reporting a security issue

**Do not open a public issue for a security vulnerability.**

This project reads privileged data through your access token and publishes generated
output to the public internet, so a defect here can disclose data that should never
have left GitLab. Report suspected vulnerabilities through
[GitLab's responsible disclosure process](https://about.gitlab.com/security/disclosure/)
rather than the issue tracker.

## Getting set up

Runtime versions are pinned in `mise.toml`. Use [mise](https://mise.jdx.dev/)
if you have it; otherwise match the versions it names manually.

```sh
npm i -g pnpm@11
pnpm install
```

To generate your own data you need a GitLab access token exported as `GITLAB_TOKEN`.
Only read scopes are required — the CLI performs no writes.

```sh
pnpm cli:run -u <your-username> -y <year>   # writes JSON into tmp/published/
pnpm astro:dev                              # serve the site from that JSON
```

For everything except changing the ETL itself, generated fixtures are enough and need no
token:

```sh
pnpm fixtures:generate                      # writes the same JSON into tmp/published/, plus a matching .env
pnpm astro:dev
```

## Before you open a merge request

```sh
pnpm verify
```

It runs the whole gate, in the order the gate has to run in:

```sh
pnpm fixtures:generate                # compile:vue, compile:astro and astro:build read tmp/published/
pnpm lint                             # pnpm lint:fix first to autofix what it can
pnpm test --coverage                  # the thresholds in vitest.config.ts are what CI enforces
pnpm compile:cli                      # typecheck the CLI
pnpm astro sync && pnpm compile:vue   # typecheck the Vue components
pnpm compile:astro                    # typecheck the pages, and the props they pass to islands
pnpm astro:build                      # verify the site builds
pnpm test:smoke                       # load the built pages in a browser and fail on any error
```

`pnpm test:smoke` needs its browser once: `pnpm exec playwright install chromium`.

The pipeline runs these same commands, so a failure locally is a failure in CI.

## Working on data handling

Most of this codebase decides what is safe to publish. If your change touches a path
under `[Data handling]` in [CODEOWNERS](CODEOWNERS), writes anything into
`tmp/published/`, or renders what one of them produces, read this first. That section
is the list, and a new processor belongs in it. A new module that decides whether a
record may be published goes in `src/cli/publishability/`, which the section covers
whole.

The core invariant:

> **Nothing the user cannot already see publicly may appear in the published output.**

Every published record passes a visibility verdict. Getting that wrong does not
produce a visible bug — it silently publishes private data to a public website,
which is why this is called out here rather than left to review.

Concretely, when adding or changing a processor:

- Take the computed `isPrivate` verdict from `src/cli/publishability/privacy.ts`, which owns
  the check order. A raw `visibility` field may narrow that answer
  afterwards, as every processor does, but it may never stand in
  for it. `src/rules/verdicts_and_logs.test.ts` counts every site that reads one, so a new read
  fails the suite until it is ruled on.
- Say how the kind buckets — its facts, its public record, its redacted one — and hand that to
  `bucket()` in `src/cli/publishability/buckets.ts`, which runs the two tests in the one order
  and returns the redaction log for the caller to report. A processor that buckets by hand
  states that order a second time.
- A record's linked objects — epics, blocking issues, ancestors — need their own verdict.
  Inheriting the parent's is not sufficient.
- Fail closed. If visibility cannot be determined, treat the record as private.
- Never log a private project path, group path, or issue title outside `logger.safe()`. Wrap an
  identifier a failure has to name in `loggableRef()`. `src/rules/verdicts_and_logs.test.ts` scans
  for both, and says in its own comments what it cannot see.

On the reading end, a page takes `tmp/published/*.json` from `readPublishedData` in
`src/cli/published_data.ts`, which parses each file against the schema the CLI wrote
it from. Importing one instead types it from the bytes on disk, and
`src/rules/published_data_imports.test.ts` fails on that.

### The reference run

What the gather publishes is pinned. `src/cli/reference/expected/` holds the output of a
run against the synthetic GitLab the test double answers for, and `pnpm test` compares a
fresh run against it byte for byte, so any change to what is published arrives as a diff.
If yours is intended, `pnpm reference:capture` rewrites those files — review that diff as
published data, because it is what a real run would put on a public site.

The world that run is driven through is calibrated: every volume in
`src/cli/testing/world.ts` — merge requests per project, pipelines per merge request, jobs
per pipeline, stars per collaborator — was measured off one recording of a real account,
and each is quoted beside where it is used. Changing one changes the output and the cost
together, so it is a recalibration rather than a tweak: say which measurement it replaces.

What that run costs is pinned the same way. `src/cli/reference/census.json` holds the API
requests it made, per processor and in total, and the suite fails on any difference — a
fall as well as a rise, so a saving is banked by the change that won it. The same
`pnpm reference:capture` rewrites the census. Spending more is allowed and is sometimes
right, a correctness fix being the usual case; it arrives as a line in your diff, and the
merge request is where you say what the extra requests buy.

That command and `pnpm reference:report`, which writes nothing, both report what the run
cost: how many API requests each processor made, and how busy the concurrency limiter was.
Both are worth reading before adding a field that needs a fresh walk over every record.

### The data interface map

[`doc/DataInterfaceMap.md`](doc/DataInterfaceMap.md) is one row per published field: which
bucket carries it, how it is fetched, what class of cost that is, which projection takes it
to a page and which island renders it. Read grouped by island at the bottom, it is what each
chart costs to fill. Both readings are worth a minute before adding a field.

It is generated — `pnpm map:generate` — and committed, and `pnpm test` fails when it and the
code disagree. So a merge request that adds a field arrives with the cost of that field in
its diff, which is the point: an expensive one is argued about at review rather than found in
a profile a year later.

Two of its columns are declared rather than derived. `src/cli/interface_map/fetching.ts` says
how each field is fetched and what that costs, and which fields exist only for a later
processor to read back off disk. The suite holds that declaration to the schemas in both
directions, so it can be out of date about how a field is fetched but never about which
fields there are — if you add one, say where it comes from there.

### Recording a real run

The synthetic world is calibrated to one account, and one account is not a distribution.
Record another to widen it, or to see what a run costs against data nobody drew:

```sh
pnpm tape:record -u <your-username> -y <year>   # a real gather, written to a tape
pnpm tape:replay --tape <the tape it names>     # the same gather again, offline
```

The recording is an ordinary run that also writes down every request and every answer.
Replaying the tape drives the whole gather with no token, no network and no rate limit,
so you can change the gather and see what it publishes differently without a real account
being involved at all. Both commands report what the run cost, and only the recording's
figures are a reading about a real gather — a replay answers from memory in microseconds.

**A tape holds the account's private work and the public work of everyone it touches.**
Tapes are written under `~/.gitlab-rebased/tapes`, outside any checkout, so no staging
command can reach one. Do not move one into the repository.

**A tape is frozen once recorded**, and `pnpm tape:record` refuses to write over one. A
re-recording changes the data underneath the measurement, so a figure taken against the
new tape cannot be compared with one taken against the old — which is the whole reason
for keeping a tape rather than gathering again. Replacing one is deleting it by hand.

## Style

[Prettier](https://prettier.io/) formats, [Biome](https://biomejs.dev/) lints, and
eslint-plugin-vue lints Vue templates — `pnpm lint:fix` runs all three. Take what it
gives you; don't hand-format.

An import that crosses between the parts of `src/` — the CLI, the web app, the shared
modules and the rules — names its target `~/…`, so moving the file that holds it changes
nothing. One to a neighbour in the same part stays relative.
`src/rules/crossing_imports.test.ts` fails a relative path that crosses.

## Commits and merge requests

Keep commits focused and their messages explanatory: what changed and why, not just what.
Expect review commit-by-commit.

Open your merge request against `main`. If it addresses an existing issue, link it.
Draft MRs are welcome for work in progress.

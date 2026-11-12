# GitLab Rebased CLI

Set up as in [CONTRIBUTING.md](../CONTRIBUTING.md#getting-set-up), or run it from the container —
see [Running from a container](./Service.md#running-from-a-container).

## Usage

```bash
pnpm cli:run -u <username> [-t <token>] [-y <year>] [-i <instance>] [--includePrivate] [--requestsPerMinute <requests>]
```

`pnpm cli:run --help` lists the flags and their defaults. What it cannot say:

- `-t, --token`: falls back to the `GITLAB_TOKEN` environment variable.
- `-i, --instanceUrl`: GitLab.com, GitLab Dedicated, or self-managed on any edition and tier. The
  pipeline passes the instance it runs on, so a fork needs no variable for this.
- `--includePrivate`: add the private work the token can read, as redacted records counted in the
  totals, with a token that must belong to the account reported on. Without it, the run reports
  public work alone, with any token: no record a visibility check redacts is written, and
  `run_capabilities.json` records `privateWork: false`, which offers no include-private control and
  makes every total a total of the public bucket. A public project may restrict its pipelines to
  members, so expect the CI figures to read low for a token that is not one.

A fork's pipeline passes `-i`, `-u`, `-y` and `--requestsPerMinute` from `CI_SERVER_URL`,
`GITLAB_USERNAME` — falling back to `GITLAB_USER_LOGIN`, whoever started the pipeline —
`GITLAB_YEAR` and `GITLAB_REQUESTS_PER_MINUTE`, and the token from `GITLAB_TOKEN`. It passes
`--includePrivate` where `GITLAB_PRIVATE_WORK` is `true`.

The token must belong to the account reported on where the run is `--includePrivate`. Which token
types work, and what a fine-grained one cannot read: [README § Step 1](../README.md#step-1-create-a-read-only-access-token).

### Output

JSON files in `tmp/published/`, which the site reads and `pnpm store:load` loads; a service can
also run the gather itself — see
[`Service.md`](Service.md).

- `run_capabilities.json`: which figures the run could not collect
- `user_info.json`: the profile
- `user_details.json`: collaborators' profiles
- `authored_merge_requests.json`, `assigned_merge_requests.json`, `reviewed_merge_requests.json`
- `issues.json`, `epics.json`
- `contributions.json`: the date and kind of each push, comment, approval and other contribution

## Pulling a report from a service

```bash
pnpm report:pull -u <username> -y <year> --from <service URL> [--gate <password>]
```

Writes a report a Rebased service already serves publicly into `tmp/published/`, and the instance,
year and gather date into `.env`, as a run would; no token. `--gate` falls back to
`REBASED_GATE_PASSWORD`; prefer the variable, since `--gate` leaves the password in shell history.

## Rate Limiting

A run sends at most `--requestsPerMinute` requests in any minute, 90 unless set, under the 100
[GitLab.com](https://docs.gitlab.com/ee/user/gitlab_com/index.html#gitlabcom-specific-rate-limits)
allows a Free user. A `RateLimit-Limit` header can lower that to nine tenths of itself, never raise
it, and a `RateLimit-Remaining` under what the run keeps in flight holds it until GitLab's minute
resets. A `429` holds every request of the run for as long as GitLab asks, up to an hour, and the
run logs how long it waits. A longer wait stops the run. What it keeps in flight and
how long it waits for an answer are `CONCURRENCY` and `REQUEST_TIMEOUT_MS` in `src/cli/client.ts`.
A query GitLab answers `Timeout on …`, or `Request timed out` twice, is asked again for half as many
records, or half a page, down to one; only a timeout at one stops the run.

## Handling Access Levels

Every record is classified public or private before it is written, and a private one is reduced to
aggregates — counts, durations, dates. See **Bucketing** and **Private aggregate** in
[`CONTEXT.md`](../CONTEXT.md). A record is public only if every check for its kind passes:

- **Group** ([`group_info_client.ts`](../src/cli/groups/group_info_client.ts)), which every kind
  with a group checks: it and every parent group are `public`, and none has `ip_restriction_ranges` or
  `share_with_group_lock` set.
- **Project** ([`project_info_client.ts`](../src/cli/projects/project_info_client.ts)): the project
  is `public` and its group passes.
- **Issue**: not confidential, the project checks, and `issues_access_level` is `enabled`.
- **Merge request**: not confidential, the project checks, and `merge_requests_access_level` and
  `repository_access_level` are `enabled`.
- **Epic**: not confidential, and its group passes.

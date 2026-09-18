# GitLab Rebased CLI

## Installation

```bash
pnpm install
```

Or from the container, which needs neither Node nor pnpm on the machine — see
[Running from a container](./Service.md#running-from-a-container).

## Usage

```bash
pnpm run cli:run -- -u <username> [-t <token>] [-y <year>] [-i <instance>] [--publicOnly]
```

`pnpm cli:run --help` lists the flags and their defaults. What it cannot say:

- `-u, --username`
- `-y, --year`
- `-t, --token`: falls back to the `GITLAB_TOKEN` environment variable.
- `-i, --instanceUrl`: GitLab.com, GitLab Dedicated, or self-managed on any edition and tier. The
  pipeline passes the instance it runs on, so a fork needs no variable for this.
- `--publicOnly`: report on the username's public work alone, with a token that need not belong to
  that account. No record a visibility check redacts is written, and `run_capabilities.json` records
  `privateWork: false`, which replaces every include-private control with a notice. A total the site
  computes over both buckets becomes a total of the public one. A run without the flag is the fuller
  report, and is what the pipeline does. A public project may restrict its pipelines to members, so
  expect the CI figures to read low for a token that is not one.

A fork's pipeline sets no flags itself. It reads `GITLAB_TOKEN`, `GITLAB_USERNAME` — falling back to
`GITLAB_USER_LOGIN`, whoever started the pipeline — and `GITLAB_YEAR`, all as CI/CD variables.

### Token Requirements

The CLI performs no writes, and accepts either token type — a legacy token is the recommended one.
It verifies that the token belongs to the account being reported on, unless the run is
`--publicOnly`.

- **Legacy token**: `read_api` is the only scope required.
- **Fine-grained token**: **all memberships** access, with Project, Group, Merge Request, Work
  Item, Pipeline, Code and Member set to **Read** on the **Group and project** tab, and User set
  to **Read** on the **User** tab.

A fine-grained token collects less. GitLab exposes no type carrying diff line counts to one, and an
epic you were assigned rather than authored is reachable only as a work item, which it may not
read either. `run_capabilities.json` records both, and the site says so where the figures would
have been.

### Output

The tool generates JSON files in `tmp/published/`, the one directory the site reads — and the one
`pnpm store:load` loads into the store the service answers out of, or `pnpm report:publish` sends to
a service over the wire. A service can also run this gather itself, writing no files at all — see
[`Service.md`](Service.md) for all three:

- `run_capabilities.json`: What the run could not collect, and why
- `user_info.json`: User profile and maintainer project details
- `reviewed_merge_requests.json`: Statistics about reviewed merge requests
- `authored_merge_requests.json`: Statistics about authored merge requests
- `assigned_merge_requests.json`: Statistics about assigned merge requests
- `issues.json`: Statistics about issues
- `epics.json`: Statistics about epics
- `network_graph.json`: Statistics about the network graph
- `user_details.json`: Statistics about the user

## Requirements

Node as `mise.toml` pins it, and a token as above.

## Rate Limiting

The CLI does not model
[GitLab.com's rate limits](https://docs.gitlab.com/ee/user/gitlab_com/index.html#gitlabcom-specific-rate-limits),
it reacts to them: a `429` is retried after the `Retry-After` the server asks for. What it keeps in
flight and how long it waits are `CONCURRENCY` and `REQUEST_TIMEOUT_MS` in `src/cli/client.ts`.

## CLI Security

The token belongs to the user being reported on, and the CLI refuses to run if it does not — unless
`--publicOnly` is passed, which writes no record a visibility check redacts, so a token from another
account reaches nothing that run publishes. Every record the token can reach is classified before it
is written either way; see [Handling Access Levels](#handling-access-levels).

### Handling Access Levels

Every record is classified public or private before it is written, and a private one is reduced to
aggregates — counts, durations, dates. See **Bucketing** and **Private aggregate** in
[`CONTEXT.md`](../CONTEXT.md). These are the checks each kind runs.

#### Group Validation

When an item can be under a GitLab Group, we run permissions checks according to [Group Access Permissions](https://docs.gitlab.com/ee/user/group/access_and_permissions.html). Here are the checks we run:

- Visibility is checked in [`group_info_client.ts`](../src/cli/groups/group_info_client.ts)
- We validate the following:
  - The group ID in question exists
  - The group is `public` or not
  - All parent groups are `public` or not
  - There are no parent groups with `ip_restriction_ranges` populated
  - There are no parent groups with `share_with_group_lock` populated

#### Project Validation

When an item can be under a GitLab Project, we run permissions checks according to [Project Visibility Levels](https://docs.gitlab.com/ee/administration/settings/visibility_and_access_controls.html#restrict-visibility-levels). Here are the checks we run:

- Visibility is checked in [`project_info_client.ts`](../src/cli/projects/project_info_client.ts)
- We validate the following:
  - The project ID in question exists
  - The project is `public` or not
  - All parent groups are `public` or not using the [Group Validation](#group-validation) logic
  - The project has `repository_access_level` set to `enabled`
  - The project has `merge_requests_access_level` set to `enabled`
  - The project has `issues_access_level` set to `enabled`

#### Issues Validation

Issues use both the [Group Validation](#group-validation) and [Project Validation](#project-validation) logic.

Additionally, we validate the following:

- The issue is not confidential
- The `issues_access_level` is set to `enabled`

#### Merge Requests Validation

Merge Requests use both the [Group Validation](#group-validation) and [Project Validation](#project-validation) logic.
Additionally, we validate the following:

- The `merge_requests_access_level` is set to `enabled`

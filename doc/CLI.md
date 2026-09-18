# GitLab Rebased CLI

A command-line interface tool that generates statistics and insights about a GitLab user's activity over a specified year.

## Installation

```bash
pnpm install
```

Or from the container, which needs neither Node nor pnpm on the machine — see
[Running from a container](./WebApp.md#running-from-a-container).

## Usage

```bash
pnpm run cli:run -- -u <username> [-t <token>] [-y <year>] [-i <instance>] [--publicOnly]
```

### Required Arguments

- `-u, --username`: GitLab username to fetch stats for

### Optional Arguments

- `-t, --token`: GitLab API token (defaults to GITLAB_TOKEN environment variable)
- `-y, --year`: Four-digit year to fetch stats for (defaults to current year)
- `-i, --instanceUrl`: GitLab instance to report on — GitLab.com, GitLab Dedicated, or self-managed
  on any edition and tier (defaults to https://gitlab.com). The pipeline passes the instance it runs
  on, so a fork needs no variable for this.
- `--publicOnly`: Report on the username's public work alone, with a token that need not belong to
  that account. No record a visibility check redacts is written, and `run_capabilities.json` records
  `privateWork: false`, which replaces every include-private control with a notice. A total the site
  computes over both buckets becomes a total of the public one. A run without the flag is the fuller
  report, and is what the pipeline does. A public project may restrict its pipelines to members, so
  expect the CI figures to read low for a token that is not one.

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
[`WebApp.md`](WebApp.md) for all three:

- `run_capabilities.json`: What the run could not collect, and why
- `user_info.json`: User profile and maintainer project details
- `reviewed_merge_requests.json`: Statistics about reviewed merge requests
- `authored_merge_requests.json`: Statistics about authored merge requests
- `assigned_merge_requests.json`: Statistics about assigned merge requests
- `issues.json`: Statistics about issues
- `epics.json`: Statistics about epics
- `network_graph.json`: Statistics about the network graph
- `user_details.json`: Statistics about the user

## Technical Details

### Dependencies

- GraphQL for API queries
- Commander.js for CLI interface
- Zod for data validation

### Architecture

The CLI follows a modular ETL (Extract, Transform, Load) architecture with the following structure:

```mermaid
graph TD
    A[CLI Entry Point] --> B[GitLab ETL]
    B --> C[ETL Processors]

    subgraph "Core Services"
        D[GitLab API Client]
        E[Logger]
        F[Config]
    end

    subgraph "Data Processors"
        G[User Info]
        H[Merge Requests]
        I[Issues]
        J[Epics]
        K[Network Graph]
    end

    C --> G
    C --> H
    C --> I
    C --> J
    C --> K

    D --> C
    E --> C
    F --> C
```

#### Directory Structure

```
src/cli/
├── main.ts                 # CLI entry point
├── config.ts              # Configuration management
├── client.ts              # GitLab API client
├── etl.ts                 # Main ETL orchestrator
├── etl_processor.ts       # Base ETL processor
├── logger.ts              # Logging utilities
├── merge_request/         # MR-related processors
├── issues/               # Issue-related processors
├── epics/                # Epic-related processors
├── network_graph/        # Social graph processors
├── groups/               # Group validation
├── projects/             # Project validation
└── user_info/           # User data processors
```

#### ETL Process Flow

```mermaid
sequenceDiagram
    participant CLI as CLI Entry
    participant ETL as ETL Orchestrator
    participant Processor as ETL Processor
    participant API as GitLab API
    participant FS as File System

    CLI->>ETL: Initialize
    ETL->>Processor: Create Processors
    loop Each Processor
        Processor->>API: Extract Data
        API-->>Processor: Raw Data
        Processor->>Processor: Transform
        Processor->>Processor: Validate
        Processor->>FS: Load to JSON
    end
    ETL-->>CLI: Complete
```

#### Processor Architecture

Each processor extends the base `ETLProcessor` class and implements:

```mermaid
classDiagram
    class ETLProcessor {
        +process()
        #abstract getProcessorName()
        #abstract getSchema()
        #abstract extract()
        #abstract transform()
        #validate()
        #load()
    }

    class ConcreteProcessor {
        +getProcessorName()
        +getSchema()
        +extract()
        +transform()
    }

    ETLProcessor <|-- ConcreteProcessor
```

The processors handle:

- Data extraction from GitLab API
- Data transformation for the web app
- Schema validation using Zod
- JSON file generation

## Requirements

- Node.js 22.12.0 or higher
- GitLab API token with appropriate permissions

## Rate Limiting

The CLI keeps at most 10 requests in flight and gives each one a 60 second timeout. It does not model
[GitLab.com's rate limits](https://docs.gitlab.com/ee/user/gitlab_com/index.html#gitlabcom-specific-rate-limits),
it reacts to them: a `429` is retried after the `Retry-After` the server asks for.

## CLI Security

The token belongs to the user being reported on, and the CLI refuses to run if it does not — unless
`--publicOnly` is passed, which writes no record a visibility check redacts, so a token from another
account reaches nothing that run publishes. Every record the token can reach is classified before it
is written either way; see [Handling Access Levels](#handling-access-levels).

### Handling Access Levels

For Data Summarization, we separate the data into public and private. Public is data that is accessible to the internet, and private can be both internal/members only/confidential/etc. Private records are reduced to aggregates — counts, durations, dates — before anything is written. Note that the site's `includePrivate` toggle controls what is _displayed_, not what is published.

The Rebased CLI tries to handle data access levels as closely and best as possible according to the following documentation:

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

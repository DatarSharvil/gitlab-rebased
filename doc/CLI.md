# GitLab Wrapped CLI

A command-line interface tool that generates statistics and insights about a GitLab user's activity over a specified year.

## Installation

```bash
pnpm install
```

## Usage

```bash
pnpm run cli:run -- -u <username> [-t <token>] [-y <year>] [-i <instance>] [-o <output>]
```

### Required Arguments
- `-u, --username`: GitLab username to fetch stats for

### Optional Arguments
- `-t, --token`: GitLab API token (defaults to GITLAB_TOKEN environment variable)
- `-y, --year`: Year to fetch stats for (defaults to current year)
- `-i, --instance`: GitLab instance URL (defaults to https://gitlab.com)
- `-o, --output`: Output path for stats JSON (defaults to "tmp")

### Token Requirements
- The GitLab API token requires the following permissions:
  - `read_api`: For accessing GitLab API
  - `read_user`: For accessing user information
  - `read_repository`: For accessing repository data

### Output

The tool generates JSON files in the specified output directory:
- `user_info.json`: User profile and maintainer project details
- `reviewed_merge_requests.json`: Statistics about reviewed merge requests
- `authored_merge_requests.json`: Statistics about authored merge requests
- `assigned_merge_requests.json`: Statistics about authored issues
- `issues.json`: Statistics about issues
- `epics.json`: Statistics about epics
- `groups.json`: Statistics about groups
- `network_graph.json`: Statistics about the network graph
- `user_details.json`: Statistics about the user

## Technical Details

### Dependencies
- GraphQL for API queries
- Commander.js for CLI interface
- Zod for data validation
- P-Queue for request rate limiting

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
src/node/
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

- Node.js 22.10.0 or higher
- GitLab API token with appropriate permissions



## Rate Limiting

We handle rate limiting according to [GitLab.com's Rate Limits](https://docs.gitlab.com/ee/user/gitlab_com/index.html#gitlabcom-specific-rate-limits). 
We set the rate threshold to 1500 requests per minute, under the 2000 limit for concurrency reasons. 

## CLI Security

It is *strongly* recommended you use an *alternative* (public) user's access token. This can be a done by creating a new personal user account in your GitLab instance and setting their profile to public.

This is so that the API calls are made as the **public** user, *and not the user you are querying.* Using an alternative token can prevent you from **accidentally exposing your organization's private data.** See the [Security and Access Tokens](../README.md#security-and-access-tokens) section for more info.


### Handling Access Levels

For Data Summarization, we separate the data into public and private. Public is data that is accessible to the internet, and private can be both internal/members only/confidential/etc. Private records are reduced to aggregates — counts, durations, dates — before anything is written. Note that the site's `includePrivate` toggle controls what is *displayed*, not what is published.

The Wrapped CLI tries to handle data access levels as closely and best as possible according to the following documentation:

#### Group Validation
When an item can be under a GitLab Group, we run permissions checks according to [Group Access Permissions](https://docs.gitlab.com/ee/user/group/access_and_permissions.html). Here are the checks we run:
  - Visibility is checked in [`group_info_client.ts`](src/node/groups/group_info_client.ts)
  - We validate the following:
    - The group ID in question exists
    - The group is `public` or not
    - All parent groups are `public` or not
    - There are no parent groups with `ip_restriction_ranges` populated
    - There are no parent groups with `share_with_group_lock` populated
    

#### Project Validation
When an item can be under a GitLab Project, we run permissions checks according to [Project Visibility Levels](https://docs.gitlab.com/ee/administration/settings/visibility_and_access_controls.html#restrict-visibility-levels). Here are the checks we run:
  - Visibility is checked in [`project_info_client.ts`](src/node/projects/project_info_client.ts)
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

Merge request confidentiality is **not** checked: the field is not requested from the API, so an MR relies on its project and group settings alone.


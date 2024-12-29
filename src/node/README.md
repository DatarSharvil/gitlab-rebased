# GitLab Wrapped CLI

A command-line interface tool that generates statistics and insights about a GitLab user's activity over a specified year.

## Features

- Fetches user profile information
- Collects statistics on reviewed merge requests
- Collects statistics on authored merge requests
- Processes both public and private repository data
- Generates detailed statistics including:
  - Code changes (additions/deletions)
  - Review durations
  - Pipeline metrics
  - File type distributions
  - Comment and commit counts

## Installation

```bash
npm install
```

##Usage

```bash
npm run cli:run -- -u <username> [-t <token>] [-y <year>] [-i <instance>] [-o <output>]
```

### Required Arguments
- `-u, --username`: GitLab username to fetch stats for

### Optional Arguments
- `-t, --token`: GitLab API token (defaults to GITLAB_TOKEN environment variable)
- `-y, --year`: Year to fetch stats for (defaults to current year)
- `-i, --instance`: GitLab instance URL (defaults to https://gitlab.com)
- `-o, --output`: Output path for stats JSON (defaults to "tmp")

## Security

### Token Requirements
- The GitLab API token requires the following permissions:
  - `read_api`: For accessing GitLab API
  - `read_user`: For accessing user information
  - `read_repository`: For accessing repository data

### Security Considerations
- API tokens should never be committed to version control
- Use environment variables or secure secret management for token storage
- The tool processes and stores data locally in the specified output directory
- Private repository information is anonymized in the output

## Output

The tool generates JSON files in the specified output directory:
- `user_info.json`: User profile and maintainer project details
- `reviewed_merge_requests.json`: Statistics about reviewed merge requests
- `authored_merge_requests.json`: Statistics about authored merge requests

## Technical Details

### Dependencies
- GraphQL for API queries
- Commander.js for CLI interface
- Zod for data validation
- P-Queue for request rate limiting

### Architecture
- ETL (Extract, Transform, Load) pattern for data processing
- Modular processor design for different data types
- Concurrent processing with rate limiting
- Type-safe data validation

## Requirements

- Node.js 22.10.0 or higher
- GitLab API token with appropriate permissions

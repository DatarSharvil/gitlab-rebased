# Exemption: no `tags: [gitlab-org]` in `.gitlab-ci.yml`

**Status:** accepted
**Date:** 2026-08-25
**DRI:** @dmeister93

## The standard

GitLab's [project creation checklist](https://handbook.gitlab.com/handbook/engineering/workflow/gitlab-repositories/#cicd-configuration)
says every project under `gitlab-org` and `gitlab-com` should use this default
CI configuration:

```yaml
include:
  - template: 'Workflows/MergeRequest-Pipelines.gitlab-ci.yml'

default:
  tags:
    - gitlab-org
```

The `gitlab-org` tag selects GitLab's internal cost-optimised runners.

## Why this project does not follow it

**Forks cannot use those runners.**

GitLab Rebased is not a service we run. Users fork the project, set CI/CD
variables, and run the pipeline in their own namespace. The pipeline running in
someone else's fork is the entire product.

A job pinned to `tags: [gitlab-org]` in a fork outside the `gitlab-org` group
finds no matching runner and hangs until it times out. Adopting the standard
would therefore break every user of the project on the first pipeline run, which
is the opposite of what the standard exists to achieve.

`Workflows/MergeRequest-Pipelines.gitlab-ci.yml` is not included either, for an
unrelated reason: the template is deprecated and its own notice says to define
`workflow:rules` manually, which `.gitlab-ci.yml` now does.

## What we do instead

The pipeline uses shared runners, which every fork has by default. The canonical
project pays the same shared-runner cost as any fork, which is a real but small
cost given the pipeline runs once per user per season.

## Revisiting

This exemption would stop being necessary only if the delivery model changed so
that pipelines no longer run in user forks. That would be a re-platform, not a
configuration change.

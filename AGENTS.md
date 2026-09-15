# AGENTS.md

Guidance for AI agents and for anyone new to GitLab Rebased.

Nothing here assumes a particular agent, editor or skill set. This file is a map:
the authoritative documents are listed below, and they are worth reading before
the code.

## What this is

GitLab Rebased builds a personal year in review from a GitLab user's activity.
Users **fork** the project, set CI/CD variables, and run a pipeline: a Node CLI
queries the GitLab API, Astro builds a static site, GitLab Pages serves it.

## Read these before changing code

| Document          | What it settles                                            |
| ----------------- | ---------------------------------------------------------- |
| `CONTEXT.md`      | Vocabulary, the publishability invariant, build and verify |
| `CONTRIBUTING.md` | DCO sign-off, local setup, the pre-merge-request gate list |
| `doc/CLI.md`      | The CLI, its flags and what its token must reach           |
| `doc/WebApp.md`   | The Astro site and its components                          |
| `CODEOWNERS`      | Which paths get a deliberate review, and why               |

Start with `CONTEXT.md`. It defines the words this project uses in schemas, commit
messages and review comments, and it carries the two rules most changes get wrong.

## Two things that are load-bearing

**The fork-and-run model.** A change that only works inside `gitlab-org` breaks
every user. Anything touching `.gitlab-ci.yml` has to run in a fork in any
namespace. `doc/decisions/ci-runner-tags-exemption.md` is the worked example: the
pipeline deliberately omits the handbook's mandated runner tags, because a job
pinned to them finds no matching runner in a fork and hangs until it times out.

**What may be published.** Most of this codebase decides what is safe to put on a
public website. A mistake there does not surface as a visible bug — it silently
publishes private data. `CONTEXT.md` defines the invariant and the vocabulary;
`CONTRIBUTING.md` has the concrete rules for adding or changing a processor.

Note that the canonical project never runs the `pages` job (`.gitlab-ci.yml`
switches it off by project id), so a green pipeline here is not evidence that
publishing works. Changes that reach `pages` want a fork pipeline that ran it.

## Before opening a merge request

```sh
pnpm verify
```

It runs the gate list in `CONTRIBUTING.md` in the one order that works — fixtures
first, because three of the later steps read `tmp/published/`. CI runs the same
commands, so a failure locally is a failure in CI.

## Issues and merge requests

Issues live on
[`gitlab-org/gitlab-rebased`](https://gitlab.com/gitlab-org/gitlab-rebased/-/issues),
and `.gitlab/` holds the templates. `glab` infers the project from `git remote`, which
in a fork is the fork — pass `-R gitlab-org/gitlab-rebased` when that matters.

**`main` moves only through a merge request** Always branch off `origin/main` before the first commit, named
`<issue-number>-<slug>`, then open the merge request against `main`. Being on `main`
is not permission to commit to it.

The project is public, and so is every merge request, comment and CI job log. Two
consequences:

- **Do not open a public issue for a security vulnerability**; follow the disclosure
  process in `CONTRIBUTING.md`. In a merge request that fixes one, describe the
  _change_, not the vulnerability — a description that explains the flaw is a roadmap
  to every unpatched fork.
- **No decision records in the diff.** No ADR, `ARCHITECTURE.md` or rationale
  document. `doc/decisions/ci-runner-tags-exemption.md` predates this and stays; do
  not add siblings. Reasoning about alternatives goes in the issue.

## Conventions

**Prose is a cost.** The reviewer reads every line you add. Change documentation
when a statement is false, or when a user has to know a behaviour, in as few words
as that takes. Reasoning about alternatives belongs in the issue, not the diff.

**Comments. Default to none.** Write one only when it carries something the code
cannot: why this ordering, why the obvious simplification breaks, what a caller must
hold, what a workaround works around. One line, at the line it is about.

Nothing above a function describing the function. The name and the signature do that.
If they do not, fix them; a preamble is how a bad name survives. Never restate the
line below, narrate a change, or describe code that is gone.

Numbers do not live in comments. A limit belongs in a named constant, a budget in a
rule under `src/rules/`, a decision in the issue. Move it, do not drop it.

Before writing one, and before deleting one: could a competent reader reconstruct
this from the code in front of them? If yes it should not exist. If no it stays.
Judge it where you stand; if you cannot tell without going looking, leave it alone.

**Parallel sessions take a worktree.** Two sessions in one working tree interleave:
`git status` shows files you never touched, and your commit lands on the other
session's branch.

```sh
git worktree add ../rebased-<topic> -b <branch> origin/main
```

Stage explicit pathspecs. `git add -A` sweeps in whatever else is in the tree.

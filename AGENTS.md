# AGENTS.md

## Previewing

A request to see something rather than change it — a merge request in Storybook, the scroll with
someone's data, a comparison with main — follows `.claude/skills/preview/SKILL.md`. A preview takes
no branch and no verify gate.

## What to read for what you are changing

Open the rows matching the paths you touch. `CONTEXT.md` is a glossary: read the section
named, not the file.

| Touching                                | Read                                                                    |
| --------------------------------------- | ----------------------------------------------------------------------- |
| A processor or fetch under `src/cli/`   | `CONTEXT.md` § Publishing; `CONTRIBUTING.md` § Working on data handling |
| `src/cli/publishability/`               | Same, plus `src/rules/bucket_reads.test.ts`'s failure text if it fails  |
| `src/web/`                              | `CONTEXT.md` § Pages; `doc/WebApp.md` § Directory Structure             |
| `src/service/`                          | `CONTEXT.md` § Serving; `doc/Service.md` § Environment Variables        |
| A log line in `src/service/`            | `CONTEXT.md` § Serving, the **Service log** entry                       |
| `src/shared/`                           | `CONTEXT.md` § What the tool is                                         |
| `src/rules/`                            | `CONTEXT.md` § Naming and placement; `src/rules/tree.ts`                |
| `Dockerfile`, `astro.config.service.ts` | `doc/Service.md` § Running from a container                             |
| `.gitlab-ci.yml`, `mise.toml`           | `doc/decisions/ci-runner-tags-exemption.md`                             |
| `doc/`, `README.md`, this file          | § Conventions below; `src/rules/document_scripts.test.ts`               |
| `.claude/`                              | `src/rules/preview_permissions.test.ts`                                 |
| `CODEOWNERS`                            | `CODEOWNERS` itself, it explains its own paths                          |

`.gitlab-ci.yml` has to run in a fork in any namespace, and the canonical project switches
the `pages` job off by project id: a green pipeline here is no evidence that publishing
works, so a change reaching `pages` wants a fork pipeline that ran it.

## Verifying

Run the loop as often as you like. Run the gate once, at the end.

```sh
pnpm vitest run <paths you touched, or their directory>
pnpm compile:cli                      # if src/cli or src/shared changed
pnpm astro sync && pnpm compile:vue   # if .vue or src/web changed
pnpm verify:quick                     # the above plus lint; no coverage, no builds
pnpm verify:cli                       # one half with its tests; also :web, :service
```

```sh
pnpm verify
```

The gate prints a line as each step starts and ends, and on failure that step's last lines and
how to rerun it alone. The canonical project's CI runs the same commands, so a failure here is a
failure there. Never run it in
the loop: it takes minutes and says nothing the loop did not.

Where a change can alter what Storybook or the OG cards draw, run `pnpm visual:compare` once,
before the merge request, and locally: the `visual-compare` job in CI is manual and several times
slower. A change that cannot reach them skips it.

## When a rule under `src/rules/` fails

Read the failure. It names the file, the rule and what to do — do not open the rule's
source. A message that says too little is a defect in the rule: fix it here.

## Files that are not for reading

Generated, reference and lock files. `.ignore` keeps them out of every ripgrep-backed
search; if you are reading one anyway, stop.

- `doc/generated/` (the data interface map; `pnpm map:generate` rewrites it)
- `src/cli/reference/expected/*.json` and `src/cli/reference/census.json` (reference-run captures)
- `pnpm-lock.yaml`
- `tmp/`, `public/` (build output)
- `src/web/assets/`

## Issues and merge requests

Issues live on
[`gitlab-org/gitlab-rebased`](https://gitlab.com/gitlab-org/gitlab-rebased/-/issues), and
`.gitlab/` holds the templates. `glab` infers the project from `git remote`, which in a fork
is the fork — pass `-R gitlab-org/gitlab-rebased` when that matters.

**`main` moves only through a merge request.** Branch off `origin/main` before the first
commit, named `<issue-number>-<slug>` where there is an issue and `<slug>` where there is
not. Being on `main` is not permission to commit to it.

The project is public, and so is every merge request, comment and CI job log. Two
consequences:

- **Never open a public issue for a security vulnerability**; use the disclosure process in
  `CONTRIBUTING.md`. A merge request fixing one describes the _change_, not the flaw: a
  description that explains it is a roadmap to every unpatched fork.
- **No decision records in the diff.** No ADR, `ARCHITECTURE.md` or rationale document.
  `doc/decisions/ci-runner-tags-exemption.md` predates this and stays; add no siblings.
  Reasoning about alternatives goes in the issue.

## Conventions

**Prose is a cost.** The reviewer reads every line you add. Change documentation when a
statement is false, or when a user has to know a behaviour, in as few words as that takes.

**Comments. Default to none.** One line, stating a fact about something outside the code
— GitLab, a browser, Node, the build, the CI runner — that the code cannot state itself.
A comment narrating the code beside it belongs in the name of the test checking it, the
failure message of the rule holding it, or the merge request. Most comments already here
narrate: match this paragraph, not them. `src/rules/comment_length.test.ts` checks a
comment's length, width and position, never its subject.

**Parallel sessions take a worktree.** Two sessions in one tree interleave: `git status`
shows files you never touched, and your commit lands on the other session's branch.

```sh
git worktree add ../rebased-<topic> -b <branch> origin/main
```

Stage explicit pathspecs. `git add -A` sweeps in whatever else is in the tree.

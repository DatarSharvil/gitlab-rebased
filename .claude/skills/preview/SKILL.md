---
name: preview
description: Preview Rebased without changing it. Use for "preview MR N" or "show me MR !N in Storybook", "run the scroll with my data", "open Storybook", or "compare this MR with main".
---

# Preview

A preview changes nothing: it takes no branch, no commit and no verify gate. The checkout's
`tmp/published/` and `.env` hold the designer's report, so the only writes to them are these two:
`mise run setup` adds the sample year where there is no report, and the report pull below replaces
it with the one the designer asked for.

Storybook and the site are servers that stay up. Start each with `run_in_background`, watch its
output for the local address it prints, then `open` that address. Storybook answers on
`http://localhost:6006`, a merge request's Storybook on `http://localhost:6007`, and the site on
`http://localhost:4321`, unless the output names another port.

## 1. Pick the checkout

mise runs no task from a `mise.toml` it has not been told to trust: when it says so, run
`mise trust` in this checkout once.

- **A merge request**: `mise run mr <n> --dry-run` prints, without running them, the commands that
  check it out; the `git worktree add` line names its worktree, `rebased-mr-<n>` beside the main
  checkout. Pass `-R gitlab-org/gitlab-rebased` when the checkout is a fork. Every later command
  for that merge request runs there, through mise's `-C <worktree>`. When glab says it is not
  logged in, the designer runs `glab auth login` themselves; it asks for their token.
- **Otherwise**: this checkout. Run `mise run setup` first when `node_modules/` is missing.

Done when you hold the checkout's path.

## 2. Run the request

**Storybook for a merge request.** `mise run mr <n>` (with the same `-R`) fetches the merge
request's head, checks it out in its worktree, installs and starts Storybook. Run it again on a
later push: it moves the worktree to the new head.

**Storybook here.** `mise run storybook`.

Storybook always draws the built-in sample year; a designer's own data shows only in the scroll.

**The scroll with the designer's data.** Their report lives on a Rebased service; ask for its
address, their username and the year if the conversation has not named them, and the gate
password if the service has one. Then, in the checkout from step 1:

```sh
pnpm report:pull -u <username> -y <year> --from <service URL> [--gate <password>]
```

In a merge request's worktree that is `mise -C <worktree> exec -- pnpm report:pull …`, after
`mise -C <worktree> run setup`. Then start the site: `mise run scroll`, or
`mise -C <worktree> run scroll`. With no report pulled, `mise run setup` leaves the built-in
sample year in place, and the scroll shows that.

**Compare a merge request with main.** Start `mise run mr <n>` as above; once it reaches
Storybook, the worktree is checked out and installed. Then:

```sh
git fetch origin main
mise -C <worktree> exec -- pnpm exec playwright install chromium   # once per machine
mise -C <worktree> exec -- pnpm visual:compare
```

It takes about a minute. Output ending `Differences above` is the check finding differences, not
failing: `open <worktree>/tmp/visual-compare/results` and name each story or card that differs.

Done when the page or the diffs are open in the designer's browser and you have told them the
address, the checkout it serves, and whose data it shows.

## 3. Hand over

Leave the servers running and say how to stop them: ask you, or press Ctrl-C where they run. A
merge request's worktree stays for the next preview; `git worktree remove <worktree>` deletes it.

With nothing installed, the merge request page links the same Storybook and sample site as
**Storybook and sample site**, from the `build` job's artifacts.

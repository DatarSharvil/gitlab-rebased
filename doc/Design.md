# Previewing a design change

**On a merge request**, **Storybook and sample site** opens its build: `tmp/storybook/index.html` is
Storybook, `public/index.html` the homepage scroll with sample data. Nothing to install.

**Locally**, after `brew install mise git glab` and `glab auth login`, in a clone. No Docker, no token:

```sh
mise trust            # once: lets mise run this clone's tasks
mise run setup        # once: toolchain, dependencies and sample data
mise run storybook    # Storybook, on http://localhost:6006
mise run scroll       # the scroll, on http://localhost:4321
mise run mr <n>       # merge request <n>'s Storybook, on http://localhost:6007, from a worktree beside this one
pnpm report:pull -u <username> -y <year> --from <service URL>   # your report, for the scroll
pnpm visual:compare   # before and after, against main
```

`report:pull` takes a report the service already shows publicly; Storybook always draws the sample
year. `visual:compare` keeps each difference's images under `tmp/visual-compare/results/`, and needs
`pnpm exec playwright install chromium` once.

**A small tweak**: branch, commit, and `glab mr create --fill --push`, linking the issue.

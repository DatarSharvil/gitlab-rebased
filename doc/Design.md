# Previewing a design change

**On a merge request**, **Storybook and sample site** opens its build: `tmp/storybook/index.html` is
Storybook, `public/index.html` the homepage scroll with sample data. Nothing to install.

**Locally**, in a clone, with Node at the version `mise.toml` pins (`mise trust && mise install`
with mise activated in your shell, or any Node installer) and `corepack enable`, which gives you
pnpm at the version `packageManager` in `package.json` pins. No Docker, no token:

```sh
pnpm install                                   # once, and after a pull that changes the lockfile
pnpm storybook                                 # Storybook, on http://localhost:6006
pnpm fixtures:generate && pnpm astro:dev       # the scroll with sample data, on http://localhost:4321
pnpm visual:compare                            # before and after, against main
```

Storybook always draws the sample year. For your own year on the scroll, export a GitLab token
with `read_api` as `GITLAB_TOKEN`, run `pnpm cli:run -u <your-username> -y <year>`, then
`pnpm astro:dev` ([CLI.md](CLI.md) has the flags). `visual:compare` keeps each difference's images
under `tmp/visual-compare/results/`, and needs `pnpm exec playwright install chromium` once.

**A small tweak**: branch, commit, and `glab mr create --fill --push`, linking the issue.

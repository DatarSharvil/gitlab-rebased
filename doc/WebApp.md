# GitLab Rebased Web App

## Technical Stack

Astro with Vue islands, styled with TailwindCSS, built to static HTML, CSS and JS. The
charting and widget packages are in `package.json`; `src/rules/declared_dependencies.test.ts`
is what keeps that list true.

Beside Tailwind's own utilities, every page has GitLab's design tokens, light and dark, and its
`gl-*` utilities, which `src/web/styles/glUtilities.ts` writes into `tmp/` from the installed
`@gitlab/ui` when Astro starts. `@gitlab/ui` is pinned to an exact version; before bumping it,
`pnpm tokens:diff <version>` prints how that version's utilities and tokens differ from the installed
one's.

## Directory Structure

The web app is everything under `src/web/`, which `astro.config.ts` sets as Astro's `srcDir` —
that is what makes `src/web/pages/` the routes. It also ships the `src/shared/` modules it has in
common with the CLI.

```
src/web/
├── components/          # What more than one page reads that is not a figure
│   ├── composables/     # Page-wide state: dark mode, reduced motion
│   ├── countup/         # Counting a figure up
│   ├── readerCard/      # The reader's card, its emblems and the archetype tiles, and how an emblem moves
│   └── rebased/         # Rebased components, and the share card
├── dashboard/, data/    # One per page: its view, its islands, the figures only it reads
├── index/               # The homepage's run, and the year it reads, which the dashboard and share card read too
├── sideQuest/           # Small games beside the run
├── projections/         # What each page publishes: the published data cut down to a reading
├── figures/             # The figures more than one page reads, computed over a projection
├── pages/               # Astro page routes
├── layouts/             # Page layouts
├── testing/             # Helpers the web app's own tests share
├── styles/              # Stylesheets
└── assets/              # Static assets
    ├── favicons/        # Favicon assets
    └── fonts/           # The TrueType instances the share card is set in
```

A page's view, its islands and the figures only it reads sit in a directory named for the page,
beside `pages/` rather than under it: Astro routes a TypeScript file in `pages/` as an endpoint.
What a second page starts reading moves out of there, to `figures/` if it is a figure computed over
a projection and to `components/` if it is anything else. No rule checks this;
`src/rules/routed_directories.test.ts` only keeps `pages/` to routes.

A route under `pages/` is the address and nothing else: it reads the report off the disk, and hands
it to the view — so the page a fork publishes and the page the service serves are one file. See
**View** and **Chrome** in [`CONTEXT.md`](../CONTEXT.md).

Astro's other two directory conventions are inverted, and neither directory is under `src/web/`:
the build writes to `public/` at the repository root, because GitLab Pages publishes whatever the
`pages` job leaves there, and takes its static input from `tmp/assets/` instead.

## Checking the story draws the same

On the canonical project, a merge request touching `src/web/`, `.storybook/` or the check itself
offers a manual `visual-compare` job: start it to check that the merge request draws the story and
the card as its merge base does. It builds Storybook on both sides, screenshots every level's
Storybook stories at a desktop and a phone width with motion reduced, renders the OG cards, and
compares them pixel by pixel, in about eight minutes. It never blocks: a difference shows as a
warning, with each one's before, after and diff images kept as an artifact for the review to judge.
It also checks that every end screen story shows its action bar whole at 1512 by 860, 1440 by 800, 1366 by 768, 1024 by 768 and 1280 by 720.

The same check runs locally in about a minute, and needs the browser once
(`pnpm exec playwright install chromium`):

```sh
pnpm visual:compare            # against the merge base with origin/main
pnpm visual:compare <commit>   # against any other commit
```

The images land under `tmp/visual-compare/results/`.

## Environment Variables

What a fork build is told about the run that wrote the report on its disk, written to `.env` by the
CLI and inlined by Vite. `src/rules/site_environment.test.ts` pairs what is written against what is
read, in both directions.

- `PUBLIC_GITLAB_YEAR`: The year the report is of
- `PUBLIC_GITLAB_INSTANCE_URL`: The instance it was gathered from
- `PUBLIC_LAST_RUN_DATE`: When that run read it

All three are read in `components/theRun.ts` and handed down from there. Whose report it is comes
off the report itself. Nothing the service renders reads any of them — see **Chrome** in
[`CONTEXT.md`](../CONTEXT.md).

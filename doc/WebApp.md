# GitLab Rebased Web App

## Technical Stack

Astro with Vue islands, styled with TailwindCSS, built to static HTML, CSS and JS. The
charting and widget packages are in `package.json`; `src/rules/declared_dependencies.test.ts`
is what keeps that list true.

Beside Tailwind's own utilities, every page has GitLab's design tokens, light and dark, and its
`gl-*` utilities, which `src/web/styles/glUtilities.ts` writes into `tmp/` from the installed
`@gitlab/ui` each time Astro starts. `@gitlab/ui` is pinned to an exact version; before bumping it,
`pnpm tokens:diff <version>` prints how that version's utilities and tokens differ from the installed
one's.

## Directory Structure

The web app is everything under `src/web/`, which `astro.config.ts` sets as Astro's `srcDir` —
that is what makes `src/web/pages/` the routes. It also ships the `src/shared/` modules it has in
common with the CLI.

```
src/web/
├── components/          # What more than one page reads that is not a figure
│   ├── composables/     # Page-wide state: dark mode, the mobile breakpoint, which bucket is showing
│   └── countup/         # Counter
├── code/, impact/, index/, overview/, social/, stats/
│                        # One per page: its view, its islands, the figures only it reads
├── projections/         # What each page publishes: the published data cut down to a reading
├── figures/             # The figures more than one page reads, computed over a projection
├── pages/               # Astro page routes
├── layouts/             # Page layouts
├── testing/             # Helpers the web app's own tests share
├── styles/              # Stylesheets
└── assets/              # Static assets
    ├── 8bit/            # Story soundtrack
    ├── favicons/        # Favicon assets
    ├── fonts/           # The TrueType subset the OG image is drawn with
    └── icons/           # SVGs imported by components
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

## Environment Variables

What a fork build is told about the run that wrote the report on its disk, written to `.env` by the
CLI and inlined by Vite. `src/rules/site_environment.test.ts` pairs what is written against what is
read, in both directions.

- `PUBLIC_GITLAB_YEAR`: The year the report is of
- `PUBLIC_GITLAB_INSTANCE_URL`: The instance it was gathered from
- `PUBLIC_LAST_RUN_DATE`: When that run read it
- `PUBLIC_GITLAB_USERNAME`: Whose it is, which the build draws into the preview card

The first three are read in `components/theRun.ts` and handed down from there; the fourth is read
by the build's own image step. Nothing the service renders reads any of them — see **Chrome** in
[`CONTEXT.md`](../CONTEXT.md).

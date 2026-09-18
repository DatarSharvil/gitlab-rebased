# GitLab Rebased Web App

The GitLab Rebased Web App is a static web application built with Astro and Vue.js that visualizes GitLab user statistics and activity data.

## Technical Stack

- **Framework**: [Astro](https://astro.build/)
- **Interactive Components**: Vue.js, v-network-graph, echarts, multiselect, vue-countup
- **Styling**: TailwindCSS, Flowbite
- **Build Output**: Static HTML/CSS/JS
- **Asset Generation**: Sharp, Satori, Resvg

## Directory Structure

The web app is everything under `src/web/`, which `astro.config.ts` sets as Astro's `srcDir` —
that is what makes `src/web/pages/` the routes. It also ships the `src/shared/` modules it has in
common with the CLI.

```
src/web/
├── components/          # What more than one page reads that is not a figure
│   ├── composables/     # Page-wide state: the dark-mode and mobile-breakpoint sources
│   └── countup/         # Counter
├── code/                # One per page, named for it: the page's view, its islands
├── impact/              # and the figures only it reads
├── index/
├── overview/
├── social/
├── stats/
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
a projection and to `components/` if it is anything else. `src/rules/module_placement.test.ts`
walks the import graph and fails on a module left in the wrong one.

A route under `pages/` is the address and nothing else: it reads the report off the disk, and hands
it to the view — so the page a fork publishes and the page the service serves are one file. See
**View** and **Chrome** in [`CONTEXT.md`](../CONTEXT.md).

Astro's other two directory conventions are inverted, and neither directory is under `src/web/`:
the build writes to `public/` at the repository root, because GitLab Pages publishes whatever the
`pages` job leaves there, and takes its static input from `tmp/assets/` instead.

## Serving a report at a URL

`src/service/` is a second set of routes over the same components, rendered per request instead of
at build time, answering out of a store rather than off the disk:

```sh
pnpm fixtures:generate && pnpm store:load   # one report in the store
pnpm store:seed                             # several subjects, over more than one year
pnpm service:dev                            # http://localhost:4321/<username>/<year>
pnpm service:build && pnpm service:start
```

The store is one SQLite file — `tmp/reports.db`, or wherever `REBASED_DATABASE` says. `pnpm
store:load` reads `tmp/published/` and the `.env` the run wrote beside it, so the instance it read,
the hour it read at and whose token it held reach the row that carries them; `--year`,
`--instanceUrl`, `--gatheredAt` and `--tokenOwner` say so where that file does not, and a load with
none of them said fails rather than guessing. It opens the database directly, so it runs where the
file is.

## Sending a report

`POST /publish` is how a report reaches the store from somewhere else, and the only way that is not
a command run beside the file:

```sh
pnpm report:publish -s https://rebased.example.org   # tmp/published/, with GITLAB_TOKEN
```

It sends what the CLI last wrote, having put it through the published schemas first so a report the
service would refuse fails locally with the same message. `--year` and `--instanceUrl` say what the
`.env` beside the report does not; nothing else about the run travels, because the service records
the rest itself.

The sender presents a token for the account the report is about, and the service asks the instance
whose it is. It is authorised on `user_info.id` — never the username in what arrives — and refused
unless the account name the report claims is the one that token holds. Everything arriving is
re-validated against the published schemas, and a refusal names the file and the field path and
quotes no value out of it, because the sender's output is a job log on a project designed to be
forked into a public one. **Sent report** in [`CONTEXT.md`](../CONTEXT.md) has the rest, including
what re-validation on arrival cannot tell you.

The other sender is a browser: see **Gathering in the browser** below.

`astro.config.service.ts` is what builds them — `output: 'server'`, the node adapter, and
`src/service/` as `srcDir`. `pnpm astro:build` reaches none of it, and
`src/rules/fork_build.test.ts` holds it that way.

A route takes its report from `reportFor` in `src/service/serving/reports.ts`, which finds it by the
username and year the path spells, and narrows it on the way out unless the reader is signed in as
the person it is about — see **Store**, **Provenance**, **Narrowing** and **Their own page** in
[`CONTEXT.md`](../CONTEXT.md). A URL naming nobody the store holds gets a 404
and `NoReport.astro`, which says as much and offers the years that subject does have.

Every page the fork publishes is served under that address — `/<subject>/<year>/overview` and its
four siblings — by the one route, which renders the same **view** the fork's page of it renders and
hands it the report and the row it was found in. Nothing it renders reads what the build was told:
the **chrome** is handed whose page this is, the year, the instance and the hour it was gathered,
so the preview card in the first response names whoever the page is about, the connection it warms
is the one that report came from, and the navbar names the subject rather than the fork owner.
`src/rules/served_reports.test.ts` fails on anything a route reaches naming `import.meta.env`, and
`src/rules/site_pages.test.ts` on a page the fork publishes and the service does not.

`/<subject>` carries no year, so it redirects to the newest one held of them rather than becoming a
second address for that page; `/<subject>/<anything-but-a-year>` is a miss, `isYear` in
`src/shared/years.ts` being what the wire schema and the `--year` flag ask too, and so is an
address naming a page the site does not have. A name spelled another way is sent to the page of it
the reader asked for rather than to the story. `YearsHeld.astro` is the control a reader moves
between years with, rendered in the navbar where there is another year to go to, beside the
sign-in. What a cache may keep is decided with which projection to serve, in
`src/service/report/caching.ts`.

## Signing in

`/` is where somebody who knows no username arrives. Signing in there routes them to the newest
report this service holds of theirs, asked for through `/reports/<subject>`; coming back to the
card later offers the years instead, because that visit is not a sign-in. What signing in grants is
named in one constant and described on no screen — #206 is where whether that is enough gets
decided. Sign-in is offered where the deployment registered an application, and not otherwise:

| Variable                  | What it names                                                      |
| ------------------------- | ------------------------------------------------------------------ |
| `REBASED_INSTANCE_URL`    | The instance a viewer signs in to, which the application is on     |
| `REBASED_OAUTH_CLIENT_ID` | That application's id, which is public — a browser holds no secret |

Both are read off the process environment, so `.env` does not carry them: Astro loads that file into
`import.meta.env`, and a page rendering per request reads neither from there. Export them on the
command that starts the service. Put them in `.env` and the page offers no sign-in and says nothing
about why.

Register it on the instance with **confidential turned off** — the form and the API both default it
on, and a public client left confidential is refused at the token endpoint with `invalid_client`,
which the failure the page shows quotes. Its one redirect URI is `<origin>/authorised`, which is
the route the browser finishes the exchange on. The exchange needs `crypto.subtle`, so it runs over
HTTPS or on localhost and nowhere else.

The authorisation lives in one cookie, written with the lifetime the instance issued and carrying
the token alone. Signing out hands it back through `/oauth/revoke` rather than only dropping it.

The service asks the instance who that token belongs to on every request carrying one, because the
page it renders depends on the answer — see **Their own page** in [`CONTEXT.md`](../CONTEXT.md). An
instance that refuses, cannot be reached, or does not answer inside the deadline gets the reader the
narrowed page rather than a failure.

Either variable unset is a service that serves reports and offers no sign-in. So is one set to an
address no endpoint can be hung off — that is a mistake, and it is named in the server log rather
than in a response, because reports are served whether or not anyone can sign in.

What is asked for and what becomes of it are **Viewer** and **Authorisation** in
[`CONTEXT.md`](../CONTEXT.md).

## Gathering in the browser

`/gather` runs the same gather the command line runs, in the tab, with what the signed-in person
authorised. It answers no request of its own: the run reads the instance directly, and the record
sets appear on the page as each passes its schema, which is the earliest anything can be shown of
one. It reports the two figures it knows about itself — when the first figure arrived, and how long
the whole run took.

Four things follow from where it runs, and none of them is a defect:

- The first request of a run is a `400` in the console. A run reads what class of token it holds by
  asking `/api/v4/personal_access_tokens/self` first, and an OAuth token is not one — the refusal is
  how the run learns to ask Doorkeeper instead, and `[Capabilities] Every field the report uses is
available` a moment later is the answer. On the command line this is a line in a job log; in a
  browser it is a red entry on a page somebody is watching.
- The chain is not ordered by cost. The network graph alone is most of a run and it runs second to
  last, so the merge-request and issue counts land early and the graph lands at the end.
- A run is charged to nobody — see **Call scope** in [`CONTEXT.md`](../CONTEXT.md).
- The lifetime the instance issued can be shorter than a run. The request after it passes is refused
  in the page rather than sent, the run stops there, and what had arrived is kept.

What is kept and where is **Shelf** in [`CONTEXT.md`](../CONTEXT.md): a run is found again after a
reload by whoever the instance answers for, so signing in again is what puts a reader back in front
of one.

A whole run offers to publish itself, and the card then links to the page it is served at. The
report is assembled off the shelf rather than out of the page, so a reader who came back after a
reload can still send it, and a run that stopped short offers nothing — the service takes every
record set or none. Publishing is the reader's decision rather than the end of the run: the gather
is theirs until they say otherwise.

## Gathering on the server

The same core again, started by a command instead of by a tab, with a token the operator has rather
than one a viewer granted:

```sh
GITLAB_TOKEN=… pnpm store:gather -u <username> -i https://gitlab.com -y <year>
```

It writes the report straight into the store the routes answer out of, and the run itself down
beside it — how far it has got, kept as it goes, and how it ended — so a run is something to read
while it is going, and one that stopped is a record rather than a gap. `--publicOnly` reads the
subject's public work alone, with a token that need not be theirs, and the row says which kind it
held. The command says what the run cost and nothing about what it read: see **Server run** in
[`CONTEXT.md`](../CONTEXT.md), which has why, and where the reason a run stopped is instead.

Nobody is waiting on one of these. Throttles are per user and per address, so a deployment can have
few in flight at once; the path this is really for is batch precompute, which is #193.

## Running from a container

`Dockerfile` builds the service and every command above into one image, which needs nothing on the
machine but a container runtime.

```sh
docker build -t rebased .
docker run -p 4321:4321 -v rebased-data:/data rebased
```

That is the address a checkout serves on, with an empty store behind it: every report address is a
404 until a report reaches one. The store is `/data/reports.db`, on a volume because a container's
own filesystem does not outlive it.

What is built in is the service and not the fork's site, which would carry the year and username
that build was told. The subject comes from the URL and everything a deployment differs by comes
from `docker run`; `src/rules/container_image.test.ts` is what holds it there.

The shortest way to a report being served is a gather straight into the store:

```sh
docker run --rm -v rebased-data:/data -e GITLAB_TOKEN rebased pnpm store:gather -u <username> -i https://gitlab.com
```

`pnpm cli:run`, `pnpm store:load` and `pnpm report:publish` run the same way. What `cli:run` writes
is on no volume, though: the report lands under `/app/tmp/published`, and the `.env` the other two
read its provenance from lands in `/app` beside it. Chain them in one container rather than passing
files between two. What `store:load` then puts in the store is on `/data`, as a row gathered any
other way is. Sign-in needs the two variables under **Signing in** passed as well; the image sets
neither, so a deployment that leaves them out serves reports and offers no sign-in.

The canonical pipeline builds the image and proves it answers a request; a fork does not, a
container being additive to fork-and-run rather than part of it. Its default branch publishes
`registry.gitlab.com/gitlab-org/gitlab-rebased:latest`, so a colleague can pull one instead of
building it.

## Components

### Core Components

The chrome, all of it handed what it names rather than reading any of it:

- `NavBar.astro`: Main navigation component, and the year and sign-in controls a service slots into it
- `NavBarLinks.astro`: The site's pages, from `sitePages.ts`, linked under the site they are of
- `Footer.astro`: Site footer
- `NavbarUserProfile.astro`: The subject of the report the page renders
- `DarkModeToggle.astro`: Theme switcher
- `LastUpdated.astro`: When the run that wrote the report read the instance
- `sitePages.ts`: The six pages there are, where a page of a site is, and what a view is handed
- `theRun.ts`: What a fork build was told about its run, which is the one place any of it is read
- `audioManager.ts`: The soundtrack the story plays through, driven by `MusicControl.vue`

### Data Visualization

Every graph, stats panel and other island is in the directory named for the page that renders it —
the network graph in `src/web/impact`, the diff and language charts in `src/web/code`, and so on.

### Title Components

- `RebasedTitle.astro`: Overview page header, in `src/web/overview`
- `ImpactTitle.vue`: Impact page header, in `src/web/impact`
- `NavbarTitle.astro`: Navigation bar title
- `UserTitle.vue`: User section headers

## Asset Generation

The web app includes automatic generation of assets during build:

### Open Graph Images

- Generated using Satori and Resvg
- Dimensions: 1200x630px
- Custom gradient background
- Dynamic text with username and year
- Output: `rebased.png`

### Favicons

- Copied from `src/web/assets/favicons`
- Automatically distributed to build directories

## Build Process

The build process happens in four main steps:

- First, we validate all environment variables and set up the necessary directories for building and storing assets.

- Next, we compile all the components - transforming Astro files into static HTML, preparing Vue components for interactivity, and processing all the TailwindCSS styles.

- Then we generate any dynamic assets needed, like Open Graph images for social media sharing. We also copy over static assets like favicons to their final locations.

- Finally, we bundle everything together into optimized files ready for static hosting. Everything ends up in the `public` directory.

## Data Flow

The data flows through the app in three main stages:

- First, the CLI tool generates JSON files containing your GitLab data (like merge requests and issues) and stores them in the `tmp/published` directory.

- Next, during build time, Astro loads these files and transforms the data into a format that our components can easily use. This transformed data is cached to optimize the static site generation.

- Finally, the data reaches our Vue components which create interactive visualizations using various charting libraries. While most of the app is static, certain interactive elements are "hydrated" (made interactive) when loaded in the browser.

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

## Build Output

The final build produces:

- Static HTML pages
- Hydrated Vue components
- Processed CSS (Tailwind)
- Generated assets (OG images, favicons)
- Client-side JavaScript for interactivity

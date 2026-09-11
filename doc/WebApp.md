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
├── components/          # UI Components
│   ├── composables/     # Page-wide state: the dark-mode and mobile-breakpoint sources
│   ├── countup/         # Counter
│   ├── graphs/          # Data visualization components
│   ├── insights/        # Heatmaps, gauges and the other derived-figure islands
│   ├── rebased/         # The year-in-review story
│   └── stats/           # Statistical display components
├── impact/              # The impact page's islands and the figures only it reads
├── projections/         # What each page publishes: the published data cut down to a reading
├── figures/             # The figures more than one page reads, computed over a projection
├── utils/               # What one page's islands compute with, until each moves beside its island
├── pages/               # Astro page routes
├── layouts/             # Page layouts
├── lib/                 # The audio manager the story plays through
├── styles/              # Stylesheets
└── assets/              # Static assets
    ├── 8bit/            # Story soundtrack
    ├── favicons/        # Favicon assets
    ├── fonts/           # The TrueType subset the OG image is drawn with
    └── icons/           # SVGs imported by components
```

A page's islands and the figures only it reads sit in a directory named for the page, beside
`pages/` rather than under it: Astro routes a TypeScript file in `pages/` as an endpoint. Only
`impact/` has one so far; the pages still to get one keep their islands under `components/` and
their figures in `utils/`.

Astro's other two directory conventions are inverted, and neither directory is under `src/web/`:
the build writes to `public/` at the repository root, because GitLab Pages publishes whatever the
`pages` job leaves there, and takes its static input from `tmp/assets/` instead.

## Components

### Core Components

- `NavBar.astro`: Main navigation component
- `Footer.astro`: Site footer
- `NavbarUserProfile.astro`: User profile display
- `DarkModeToggle.astro`: Theme switcher
- `CalculationTooltip.vue`: Information tooltips
- `LastUpdated.astro`: Last update timestamp

### Data Visualization

- You can find a lot of the graphs in the `src/web/components/graphs` directory
- You can find a lot of the stats in the `src/web/components/stats` directory
- The network graph the "Impact" page renders is in `src/web/impact`

### Title Components

- `RebasedTitle.astro`: Main title component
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

Required for build:

- `PUBLIC_GITLAB_YEAR`: Target year for statistics
- `PUBLIC_GITLAB_USERNAME`: GitLab username

## Build Output

The final build produces:

- Static HTML pages
- Hydrated Vue components
- Processed CSS (Tailwind)
- Generated assets (OG images, favicons)
- Client-side JavaScript for interactivity

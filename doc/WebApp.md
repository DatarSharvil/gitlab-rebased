# GitLab Rebased Web App

The GitLab Rebased Web App is a static web application built with Astro and Vue.js that visualizes GitLab user statistics and activity data.

## Technical Stack

- **Framework**: [Astro](https://astro.build/)
- **Interactive Components**: Vue.js, v-network-graph, echarts, multiselect, vue-countup
- **Styling**: TailwindCSS, Flowbite
- **Build Output**: Static HTML/CSS/JS
- **Asset Generation**: Sharp, Satori, Resvg

## Directory Structure

```
src/
├── components/           # UI Components
│   ├── graphs/          # Data visualization components
│   ├── stats/           # Statistical display components
│   ├── composables/     # Page-wide state: the dark-mode and mobile-breakpoint sources
│   └── countup/         # counter
├── pages/               # Astro page routes
├── layouts/             # Page layouts
├── assets/             # Static assets
│   └── favicons/       # Favicon assets
└── public/             # Public static files
```

## Components

### Core Components

- `NavBar.astro`: Main navigation component
- `Footer.astro`: Site footer
- `NavbarUserProfile.astro`: User profile display
- `DarkModeToggle.astro`: Theme switcher
- `CalculationTooltip.vue`: Information tooltips
- `LastUpdated.astro`: Last update timestamp

### Data Visualization

- You can find a lot of the graphs in the `src/components/graphs` directory
- You can find a lot of the stats in the `src/components/stats` directory
- The network graph under the "Impact" section is in `src/components/graphs/network`

### Title Components

- `RebasedTitle.astro`: Main title component
- `ImpactTitle.astro`/`.vue`: Impact section headers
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

- Copied from `src/assets/favicons`
- Automatically distributed to build directories

## Build Process

The build process happens in four main steps:

- First, we validate all environment variables and set up the necessary directories for building and storing assets.

- Next, we compile all the components - transforming Astro files into static HTML, preparing Vue components for interactivity, and processing all the TailwindCSS styles.

- Then we generate any dynamic assets needed, like Open Graph images for social media sharing. We also copy over static assets like favicons to their final locations.

- Finally, we bundle everything together into optimized files ready for static hosting. Everything ends up in the `public` directory.

## Data Flow

The data flows through the app in three main stages:

- First, the CLI tool generates JSON files containing your GitLab data (like merge requests and issues) and stores them in the `tmp` directory.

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

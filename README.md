# GitLab Rebased ✨

> Your year at GitLab, rebased.

![GitLab Rebased](./doc/images/rebased_preview.png){width=1000}

![GitLab Rebased](./doc/images/rebased_1.png){width=1000} ![GitLab Rebased](./doc/images/rebased_2.png){width=1000}

Fork this repository, set one CI/CD variable, run the pipeline. See
[Getting Started](#getting-started).

> **Origin**: This project was created by [Michael Angelo Rivera](https://gitlab.com/michaelangeloio) as an independent community project. It is now maintained by GitLab. Our thanks to Michael Angelo and to everyone who contributed before us. Their work is preserved in this repository's history.

## How it Works

```mermaid
flowchart LR
    A(("Fork")) --> B(("Pipeline")) --> C["CLI"]
    C <-->|"API calls"| D[("GitLab API")]
    C --> E[("JSON")] --> F["Astro build"] --> G["GitLab Pages"]
```

What you'll get:

- A personal website for your GitLab Rebased to share
- A summary of your year at GitLab, including your top MRs, commenters, issues, and more
- A generated Open Graph image for your GitLab Rebased (available at `<your_website>/rebased.png`)

Everything runs in your fork, and runs locally too: see
[CONTRIBUTING.md](./CONTRIBUTING.md) for a local build.

# Getting Started

Four steps, about five minutes of your time; the pipeline then takes around ten.

## Step 1: Create a read-only access token

Create the token on **the account you want the Rebased for**.

Set an expiry of 30 days or less, and revoke the token once your Rebased is built.

**We recommend a legacy token**, which is the simpler choice and gives the fuller report.
[Create one](https://gitlab.com/-/user_settings/personal_access_tokens?name=gitlab-rebased&scopes=read_api);
the link preselects `read_api`, the only scope needed.

**A fine-grained token is supported** and collects less. Give it **all memberships** access, and
set Project, Group, Merge Request, Work Item, Pipeline, Code and Member to **Read** on the
**Group and project** tab, and User to **Read** on the **User** tab.

Two things it cannot read: GitLab exposes the types carrying diff line counts to no fine-grained
token, and an epic you were assigned rather than authored is reachable only as a work item, which
it also may not read — your Rebased says so where both sets of figures would have been.

**A record whose project or group the token cannot read at all is left out**, or redacted with
`GITLAB_PRIVATE_WORK`, and the run counts those in the job log. That is any private project you are
not a member of, whichever token you use, and for a fine-grained token an internal one as well — the
ordinary visibility on a self-managed instance.

## Step 2: Fork this project

[Fork](https://docs.gitlab.com/user/project/repository/forking_workflow/) this project into your
own namespace. Your fork is what runs the pipeline and hosts your site.

## Step 3: Add the token as a CI/CD variable

In your fork, go to **Settings -> CI/CD -> Variables** and add one variable:

| Field      | Value                 |
| ---------- | --------------------- |
| Key        | `GITLAB_TOKEN`        |
| Value      | the token from step 1 |
| Visibility | **Masked and hidden** |

Four variables are optional:

- `GITLAB_USERNAME`: the account to report on. Defaults to whoever runs the pipeline.
- `GITLAB_YEAR`: a four-digit year, for example `2026`. Defaults to the year the pipeline runs.
- `GITLAB_REQUESTS_PER_MINUTE`: the most API requests the run sends in a minute. Defaults to `90`,
  under GitLab.com's limit for a Free user; raise it to what your plan allows.
- `GITLAB_PRIVATE_WORK`: `true` adds the work your token can see that is not public, as counts,
  durations and dates.

## Step 4: Run the pipeline

Go to **Build -> Pipelines -> New pipeline** and run it on your default branch. The `pages` job
fetches your data, builds the site and deploys it.

## Share your GitLab Rebased ✨

The `pages` job prints your URL when it finishes. You can also find it under **Deploy -> Pages**,
or through the **GitLab Pages** link on your project's overview page.

![pages_url](./doc/images/pages_url.png){width=200}

GitLab gives each Pages site its own domain, so the URL is not one you can guess from your
username.

## Keeping your GitLab Rebased private

Your Rebased is public by default. To restrict it, go to
**Settings -> General -> Visibility, project features, permissions -> Pages** and choose
**Only Project Members**.

![pages_visibility](./doc/images/pages_visibility.png){width=300}

Job logs are visible to everyone who can see the project, so set **CI/CD** to **Only Project
Members** in the same place if that matters to you.

## What your token can see

The token is read-only: the CLI performs no writes.

Whatever the token can reach that is not public — confidential issues, private projects, internal
merge requests — is left out unless `GITLAB_PRIVATE_WORK` is `true`, and is then reduced to counts,
durations and dates before anything is written to the site. If a record cannot be reduced, the build
fails rather than publishing it. The reduction cannot be turned off; see
[Handling Access Levels](./doc/CLI.md#handling-access-levels) for the detail.

# Troubleshooting

**`Error: GitLab API token is required`** — the `GITLAB_TOKEN` variable is not reaching the job.
Check that it is set on your fork, and if you ticked **Protect variable**, that you are running
the pipeline on a protected branch.

# Feedback and contributing

Open an issue or a merge request; [CONTRIBUTING.md](./CONTRIBUTING.md) says how.

## Previewing a change

On a merge request, **Storybook and sample site** opens its build: `tmp/storybook/index.html` is
Storybook, `public/index.html` the homepage with sample data. Nothing to install.

Locally, in a clone, with Node at the version `mise.toml` pins (`mise install`, or any Node
installer) and `corepack enable` for the pnpm `package.json` pins. No Docker, no token:

```sh
pnpm install                                # once, and after a pull that changes the lockfile
pnpm storybook                              # Storybook, on http://localhost:6006
pnpm fixtures:generate && pnpm astro:dev    # the homepage with sample data, on http://localhost:4321
pnpm visual:compare                         # before and after, against main
```

Storybook always draws the sample year. `visual:compare` keeps each difference's images under
`tmp/visual-compare/results/`, and needs `pnpm exec playwright install chromium` once. Your own
year, the service and the gates are in [CONTRIBUTING.md](./CONTRIBUTING.md#getting-set-up).

# License

This project is open source under the MIT Expat license. See the [LICENSE](./LICENSE) file for details.

# GitLab Rebased ✨

> Your year at GitLab, rebased.

![GitLab Rebased](./doc/rebased_preview.png){width=1000}

![GitLab Rebased](./doc/rebased_1.png){width=1000} ![GitLab Rebased](./doc/rebased_2.png){width=1000}

GitLab Rebased is an easy way to export and visualize your year at GitLab.

Getting started is easy! All you need to do is fork this repository and set one CI/CD variable.

To get started, see the [Getting Started](#getting-started) section.

> **Origin**: This project was created by [Michael Angelo Rivera](https://gitlab.com/michaelangeloio) as an independent community project. It is now maintained by GitLab. Our thanks to Michael Angelo and to everyone who contributed before us. Their work is preserved in this repository's history.

## How it Works

GitLab Rebased is comprised of 3 key components:

1. The [GitLab Rebased CLI](./doc/CLI.md#gitlab-rebased-cli)
2. The [GitLab Rebased Web App](./doc/WebApp.md#gitlab-rebased-web-app)
3. [GitLab Pages](https://docs.gitlab.com/ee/user/project/pages/) (for deployment)

What you'll get with GitLab Rebased:

- A personal website for your GitLab Rebased to share
- A summary of your year at GitLab, including your top MRs, commenters, issues, and more
- A generated Open Graph image for your GitLab Rebased (available at `<your_website>/rebased.png`)

Here's a quick overview of how the two components work together:

```mermaid
flowchart LR
    A(("🍴 Fork Project")) --> B(("⚡ Run Pipeline"))
    B --> C["🤖 GitLab Rebased CLI"]
    C <-->|"API Calls"| D[("🌐 GitLab API")]
    C --> E[("📁 JSON Files")]
    E --> F["🚀 Astro Build"]
    F --> G["📦 Static Files"]
    G --> H["🌍 GitLab Pages"]

    classDef primary fill:#2D333B,stroke:#444,stroke-width:2px,color:white
    classDef secondary fill:#22272E,stroke:#444,stroke-width:2px,color:white
    classDef storage fill:#1C2128,stroke:#444,stroke-width:2px,color:white

    class A,B primary
    class C,F,H secondary
    class D,E,G storage
```

Located under [`src/node`](./src/node), the CLI is a Node.js based command-line tool responsible for fetching data, some summarization, and exporting the data. When you run the pipeline, we compile the CLI fresh from the source code and run it based off of your configured Environment Variables. It includes a rate limiter, access level validation, schema validation, and more. You can find more details in the [GitLab Rebased CLI](./doc/CLI.md#gitlab-rebased-cli) section.

The Web App is a Static Web application located under [`src/pages`](./src/pages) and [`src/components`](./src/components). It's build with Astro for static compilation and Vue.js for interactivity. The Web App requires the data exported by the CLI. You can find more details in the [GitLab Rebased Web App](./doc/WebApp.md#gitlab-rebased-web-app) section.

A unique aspect of this project is being able to run everything locally. You can clone this repository, install the dependencies, and run the same commands as the pipeline to generate your own build assets. This is useful if you'd like to make any custom changes or deploy the build assets to your own domain (not hosted by GitLab Pages).

# Getting Started

Four steps, about five minutes.

## Step 1: Create a read-only access token

Create the token on **the account you want the Rebased for**. The CLI checks that the token's
owner matches that account and stops if it does not.

Set an expiry of 30 days or less, and revoke the token once your Rebased is built.

**We recommend a legacy token**, which is the simpler choice and gives the fuller report.
[Create one](https://gitlab.com/-/user_settings/personal_access_tokens?name=gitlab-rebased&scopes=read_api);
the link preselects `read_api`, the only scope needed.

**A fine-grained token is supported** and collects less. Give it **all memberships** access, and
set Project, Group, Merge Request, Work Item, Pipeline, Code and Member to **Read** on the
**Group and project** tab, and User to **Read** on the **User** tab.

Three things it cannot read: GitLab exposes the types carrying diff line counts to no fine-grained
token, and an epic you were assigned rather than authored is reachable only as a work item, which
it also may not read — your Rebased says so where both sets of figures would have been. It is also
refused the CI jobs of a pipeline that ran in a project you are not a member of; the run says how
many pipelines that cost you, and the site shows the shortened job totals without comment.

**A record whose project or group the token cannot read at all is published redacted**, and the run
counts those in the job log. That is any private project you are not a member of, whichever token
you use, and for a fine-grained token an internal one as well — the ordinary visibility on a
self-managed instance.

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

Two variables are optional:

- `GITLAB_USERNAME`: the account to report on. Defaults to whoever runs the pipeline.
- `GITLAB_YEAR`: a four-digit year, for example `2026`. Defaults to the year the pipeline runs.

## Step 4: Run the pipeline

Go to **Build -> Pipelines -> New pipeline** and run it on your default branch. The `pages` job
fetches your data, builds the site and deploys it. It usually takes around ten minutes.

## Share your GitLab Rebased ✨

The `pages` job prints your URL when it finishes. You can also find it under **Deploy -> Pages**,
or through the **GitLab Pages** link on your project's overview page.

![pages_url](./doc/pages_url.png){width=200}

GitLab gives each Pages site its own domain, so the URL is not one you can guess from your
username.

## Keeping your GitLab Rebased private

Your Rebased is public by default. To restrict it, go to
**Settings -> General -> Visibility, project features, permissions -> Pages** and choose
**Only Project Members**.

![pages_visibility](./doc/pages_visibility.png){width=300}

Job logs are visible to everyone who can see the project, so set **CI/CD** to **Only Project
Members** in the same place if that matters to you.

## What your token can see

The token is read-only: the CLI performs no writes.

Whatever the token can reach that is not public — confidential issues, private projects, internal
merge requests — is reduced to counts, durations and dates before anything is written to the site.
If a record cannot be reduced, the build fails rather than publishing it. This cannot be turned
off; see [Handling Access Levels](./doc/CLI.md#handling-access-levels) for the detail.

# Troubleshooting

**`Error: GitLab API token is required`** — the `GITLAB_TOKEN` variable is not reaching the job.
Check that it is set on your fork, and if you ticked **Protect variable**, that you are running
the pipeline on a protected branch.

# Feedback & Issues

If you have any feedback, please create an issue or submit a merge request! If you ❤️ GitLab Rebased, please give the project a star.

# Contributing

If you'd like to contribute to GitLab Rebased, please see the [CONTRIBUTING.md](./CONTRIBUTING.md) file.

# License

This project is open source under the MIT Expat license. See the [LICENSE](./LICENSE) file for details.

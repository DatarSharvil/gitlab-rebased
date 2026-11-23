# Running GitLab Rebased in your fork

Four steps, about five minutes of your time; the pipeline then takes around ten.

```mermaid
flowchart LR
    A(("Fork")) --> B(("Pipeline")) --> C["CLI"]
    C <-->|"API calls"| D[("GitLab API")]
    C --> E[("JSON")] --> F["Astro build"] --> G["GitLab Pages"]
```

## Step 1: Create a read-only access token

Create the token on **the account you want the Rebased for**.

Set an expiry of 30 days or less, and revoke the token once your Rebased is built.

**We recommend a legacy token**, which is the simpler choice and gives the fuller report.
[Create one](https://gitlab.com/-/user_settings/personal_access_tokens?name=gitlab-rebased&scopes=read_api);
the link preselects `read_api`, the only scope needed.

**A fine-grained token is supported** and collects less. Give it **all memberships** access, and
set Project, Group, Merge Request, Work Item, Pipeline, Code and Member to **Read** on the
**Group and project** tab, and User to **Read** on the **User** tab.

Three things it cannot read: GitLab exposes the types carrying diff line counts to no fine-grained
token, an epic you were assigned rather than authored is reachable only as a work item, which
it also may not read, and Rebased does not yet read your achievements with one — your Rebased says
so where those figures would have been.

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

## Finding your site

The `pages` job prints your URL when it finishes. You can also find it under **Deploy -> Pages**,
or through the **GitLab Pages** link on your project's overview page.

![pages_url](./images/pages_url.png){width=200}

GitLab gives each Pages site its own domain, so the URL is not one you can guess from your
username.

## Keeping it private

Your Rebased is public by default. To restrict it, go to
**Settings -> General -> Visibility, project features, permissions -> Pages** and choose
**Only Project Members**.

![pages_visibility](./images/pages_visibility.png){width=300}

Job logs are visible to everyone who can see the project, so set **CI/CD** to **Only Project
Members** in the same place if that matters to you.

## What your token can see

The token is read-only: the CLI performs no writes.

Whatever the token can reach that is not public — confidential issues, private projects, internal
merge requests — is left out unless `GITLAB_PRIVATE_WORK` is `true`, and is then reduced to counts,
durations and dates before anything is written to the site. If a record cannot be reduced, the build
fails rather than publishing it. The reduction cannot be turned off; see
[Handling Access Levels](./CLI.md#handling-access-levels) for the detail.

## Troubleshooting

**`Error: GitLab API token is required`** — the `GITLAB_TOKEN` variable is not reaching the job.
Check that it is set on your fork, and if you ticked **Protect variable**, that you are running
the pipeline on a protected branch.

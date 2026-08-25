# GitLab Wrapped 🎁

> Your year at GitLab, wrapped up nicely!

![GitLab Wrapped](./doc/wrapped_preview.png){width=1000}

![GitLab Wrapped](./doc/wrapped_1.png){width=325} ![GitLab Wrapped](./doc/wrapped_2.png){width=325}

GitLab Wrapped is an easy way to export and visualize your year at GitLab. To see it in action, check out https://michaelangelorivera.gitlab.io/gitlab-wrapped.

Getting started is easy! All you need to do is fork this repository and set up some environment variables.

To get started, see the [Getting Started](#getting-started) section.

> **Origin**: This project was created by [Michael Angelo Rivera](https://gitlab.com/michaelangeloio) as an independent community project. It is now maintained by GitLab. Our thanks to Michael Angelo and to everyone who contributed before us. Their work is preserved in this repository's history.

## How it Works

Wrapped is comprised of 3 key components:

1. The [GitLab Wrapped CLI](./doc/CLI.md#gitlab-wrapped-cli)
2. The [GitLab Wrapped Web App](./doc/WebApp.md#gitlab-wrapped-web-app)
3. [GitLab Pages](https://docs.gitlab.com/ee/user/project/pages/) (for deployment)

What you'll get with GitLab Wrapped:

- A personal website for your Wrapped to share
- A summary of your year at GitLab, including your top MRs, commenters, issues, and more
- A generated Open Graph image for your Wrapped (available at `<your_website>/wrapped.png`)

Here's a quick overview of how the two components work together:

```mermaid
flowchart LR
    A(("🍴 Fork Project")) --> B(("⚡ Run Pipeline"))
    B --> C["🤖 GitLab Wrapped CLI"]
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

Located under [`src/node`](./src/node), the CLI is a Node.js based command-line tool responsible for fetching data, some summarization, and exporting the data. When you run the pipeline, we compile the CLI fresh from the source code and run it based off of your configured Environment Variables. It includes a rate limiter, access level validation, schema validation, and more. You can find more details in the [GitLab Wrapped CLI](./doc/CLI.md#gitlab-wrapped-cli) section.

The Web App is a Static Web application located under [`src/pages`](./src/pages) and [`src/components`](./src/components). It's build with Astro for static compilation and Vue.js for interactivity. The Web App requires the data exported by the CLI. You can find more details in the [GitLab Wrapped Web App](./doc/WebApp.md#gitlab-wrapped-web-app) section.

A unique aspect of this project is being able to run everything locally. You can clone this repository, install the dependencies, and run the same commands as the pipeline to generate your own build assets. This is useful if you'd like to make any custom changes or deploy the build assets to your own domain (not hosted by GitLab Pages).

# Getting Started

Setting up your own Wrapped should take no more than 5 minutes. We'll split this section into two sections:

1. [Creating a *Public* GitLab Wrapped for your work account](#creating-a-public-gitlab-wrapped)
   - This is for open source organizations/projects like GitLab (GitLab employees), community members contributing via work accounts, etc.
   - For security reasons, it requires your work account to be **public** and a **personal account to be created**.
   - This is the **recommended** way to create a Wrapped for GitLab employees.
2. [Creating a *Public* GitLab Wrapped for your personal account](#creating-a-public-gitlab-wrapped)
   - This is for personal accounts such as community members contributing via personal account.
   - Requires a public email on your GitLab account.
3. [Creating a *Private* GitLab Wrapped](#creating-a-private-gitlab-wrapped)
   - This is for private organizations/projects that do not want to expose their data to the public internet.
   - This is an **optional** way to create a Wrapped. *Please use this only if you know what you are doing.*

Please read the Instructions below carefully!

There's also an [n8n workflow](https://n8n.io/workflows/12394-generate-your-gitlab-year-in-review-wrapped-report-automatically/) available that automates the fork and setup process if you prefer that approach.

## Creating a *Public* GitLab Wrapped

If you are part of an open source organization/project (like being a GitLab employee), follow Step 1a.  
If you are a community contributor working from your personal account, skip to Step 1b.

### Step 1a: Create a **separate** GitLab account and Access Token

> **Important**: Don't use your work account's access token, as it could expose private repositories, confidential issues, or internal merge requests in your wrapped statistics.

GitLab Wrapped requires a GitLab access token. For security purposes, we recommend creating a **separate and personal** GitLab account for your Wrapped and using that account's access token. Make sure that this personal account has no access to your organization's private data. Please read the [Security and Access Tokens](#security-and-access-tokens) section for more information.

Here are the steps to create a new access token:

- Log out of your work account
- Log into your **personal** account
- Go to Preferences -> Access Tokens
- Create a new access token with the following scopes: `api`, `read_repository`, `read_api`, `read_user`. After creating your wrapped, you should either revoke this new access token or set the expiry to a reasonable time-frame.
  - https://gitlab.com/-/user_settings/personal_access_tokens?name=GitLab-wrapped-2025&description=GitLab+wrapped+2025&scopes=api,read_repository,read_api,read_user

You will still be creating the wrapped for your work or target account, but will be using the personal account's access token.

> **Why?**  You risk exposing your organization's private data if use the *same* account as your access token since API calls are made with privileged access. Using a separate account is the best way to prevent this. See the [Security and Access Tokens](#security-and-access-tokens) section for more info.

### Step 1b: Create a personal GitLab access token

Here are the steps to create a new access token:

- Login to your personal Gitlab account
- Go to Preferences -> Access Tokens
- Create a new access token with the following scopes: `api`, `read_repository`, `read_api`, `read_user`. After creating your wrapped, you should either revoke this new access token or set the expiry to a reasonable time-frame.

### Step 2: Fork this Repository

Next up, you'll want to [Fork](https://docs.gitlab.com/ee/user/project/repository/forking_workflow.html) this Repository! Forking enables you to run your own [CI/CD pipelines](https://docs.gitlab.com/ee/ci/pipelines/) to create your Wrapped. You can either fork it under your own account or organization account, so long as you are using your *personal* account's access token described in [Step 1a](#step-1a-create-a-separate-gitlab-account-and-access-token).

![forking](./doc/fork_screenshot.png){width=300}

Ensure you create the fork under your username's namespace. It should look something like this:

![forking](./doc/fork_screenshot2.png){width=600}

### Step 3: Setup Environment Variables

GitLab Wrapped requires 3 environment variables to be configured before you run the [GitLab Pages](https://docs.gitlab.com/ee/user/project/pages/) pipeline.

Go to Settings -> CI/CD -> Variables under your forked repository and add the following variables:

#### **You must check the "Protect variable" flags for this variable:**

- `GITLAB_TOKEN`: This is the access token you created in [Step 1a](#step-1a-create-a-separate-gitlab-account-and-access-token) or [Step 1b](#step-1b-create-a-personal-gitlab-access-token). Again, **ensure** that this access token is made under your **personal** account so that you are only reading public data! Ensure you set the variable to **Masked and hidden** so that it is not exposed.

#### **Optional variables:**

- `GITLAB_USERNAME`: This is the username of the account you are creating the Wrapped for. This can be any public GitLab account. You can set this Visible. If not specified, this is set to be the username of the account triggering the pipeline.
- `GITLAB_YEAR`: This is the year you want to create the Wrapped for. It must be the full year (e.g. `2025`). This can also be Visible.  If not specified, this is the year when the pipeline is run.

Here's some screenshots for reference:

![gitlab_username](./doc/ci_cd_username.png){width=200 height=200} ![gitlab_year](./doc/ci_cd_year.png){width=200 height=200} ![gitlab_access_token](./doc/ci_cd_access_token.png){width=200 height=200} ![ci_cd_variables](./doc/ci_cd_vars.png){width=200 height=200}

### Step 4: Ensure Pages is Enabled

Go to General Settings -> Visibility, project features, permissions -> `Pages` and ensure that Pages is enabled. Also ensure you have "Everyone With Access" set if you'd like to share it with the public.

![pages_enabled](./doc/gitlab_pages.png){width=300}

### Step 5: Run the Pipeline

Once you've set up the variables, you can run the pipeline by going to Build -> Pipelines -> "New Pipeline".

You don't need to set any other variables, just click "New Pipeline". You can optionally override the variables if you'd like.

![run_pipeline](./doc/run_pipeline.png){width=500}

You can then watch GitLab Wrapped build and deploy to your GitLab Pages by going to the `pages` job!

![pages_job](./doc/pages_job.png){width=500}

### Step 6: Share your GitLab Wrapped 🎁

Once the pipeline is complete, you can share your Wrapped by going to the URL under the `pages` job.

- You can also view your Wrapped url at `https://<your-gitlab-username>.gitlab.io/gitlab-wrapped`!
- You can also find your Wrapped url in the `Pages` section of your repository's settings or on right sidebar of your repository.

![pages_url](./doc/pages_url.png){width=200}

## Creating a *Private* GitLab Wrapped

If you'd like to get a wrapped, but don't want to share your data publicly with the internet, follow this section.

Before proceeding, please read the general steps for creating a Wrapped above (Section 1: [Creating a *Public* GitLab Wrapped](#creating-a-public-gitlab-wrapped)).

The key difference between this section and the previous section is that this section is assuming you are using *the same* account for your Wrapped as your access token. Approach this section with caution and use at your own risk.

There are different ways of controlling access to your Wrapped. You can view the sections below for more information.

**Important Note**: If you're using the same account as your access token, the [GitLab Wrapped CLI](./doc/CLI.md#gitlab-wrapped-cli) will still, by default, separate and mark private data as such. This validation is done according to the data that comes back from the instance server. This is not foolproof and should not be used as a security measure. For more information on how the CLI handles access levels, see the [CLI Security](./doc/CLI.md#cli-security) section.

If you wish to disable this validation, see the [Unsafe Mode](#unsafe-mode) section.

### Controlling Access through GitLab Pages

Before creating your Wrapped, and after you've forked the repository, go to General Settings -> Visibility, project features, permissions -> `Pages` and ensure that Pages is enabled. Then you can set the visibility of your Pages to "Only Project Members".

![pages_visibility](./doc/pages_visibility.png){width=300}

### Controlling CI/CD Visibility Access

If you're using the same access token as your target GitLab account, you should additionally set the visibility of your project's CI/CD to "Only Project Members".

### Unsafe Mode

You can also set the visibility of your Wrapped to "Unsafe" by setting the `GITLAB_UNSAFE_MODE` environment variable to `true`. This tells the [GitLab Wrapped CLI](./doc/CLI.md#gitlab-wrapped-cli) to not [validate access levels](./doc/CLI.md#handling-access-levels) and instead mark all data as public.

Some examples of data that would be marked as public:

- issue `#123` is confidential
- MR `!123` is under a project with MR visibility set to `private` or `internal`

This is not recommended for a public Wrapped since it can expose private data.

If you wish to use this mode, please ensure you have the following settings:

- CD/CD Visibility set to Project Members only (since confidential data can be logged)
- Pages Visibility set to Project Members only
- Project visibility set to Private

I am not responsible for any data that is exposed due to this mode. Please use at your own risk.
## Security and Access Tokens

Understanding how access tokens work is crucial for safely using GitLab Wrapped. Here's a visual explanation of how the system works:

```mermaid
flowchart LR
    A["🔑 Personal Account\nAccess Token"] -->|"Only Public\nData Access"| B["🤖 GitLab Wrapped"]
    B -->|"Fetches Data For"| C["👤 Target Account\n(Your Work Account)"]
    
    D["❌ Work Account\nAccess Token"] -->|"Has Access to\nPrivate Data"| E["⚠️ Risk of Data\nExposure"]
    
    style A fill:#2DA44E,stroke:#444,stroke-width:2px,color:white
    style B fill:#2D333B,stroke:#444,stroke-width:2px,color:white
    style C fill:#2D333B,stroke:#444,stroke-width:2px,color:white
    style D fill:#CF222E,stroke:#444,stroke-width:2px,color:white
    style E fill:#CF222E,stroke:#444,stroke-width:2px,color:white
```

### Why Use a Separate Access Token?

1. **Data Privacy**: When you use your work account's access token, the API calls have access to all private data your account can see. This risks accidentally exposing confidential information.
2. **Access Control**: The personal account token only needs read-only permissions and can only see public data, making it a safer choice.

### Example Setup

- Work Account: `@sarah-gitlab` (account you want to create the wrapped for)
- Personal Account: `@sarah-personal` (account whose token you'll use)

In this case, you would:

1. Create the access token under `@sarah-personal`
2. Configure the wrapped to generate stats for `@sarah-gitlab`
3. Since `@sarah-personal` only has public access, there's no risk of exposing private data

> **Important**: Don't use your work account's access token, as it could expose private repositories, confidential issues, or internal merge requests in your wrapped statistics.

# Troubleshooting

If you get the following error, you have not checked the `Expand variable` flag in your CI/CD variable settings:

![Variable not expanded](./doc/variable_not_expanded.png)

# Feedback & Issues

If you have any feedback, please create an issue or submit a merge request! I'd love to hear your thoughts and ideas. If you ❤️  GitLab Wrapped, please give the project a star and follow me on [Twitter](https://x.com/michaelanglo_io) for updates!

# Contributing

If you'd like to contribute to GitLab Wrapped, please see the [CONTRIBUTING.md](./CONTRIBUTING.md) file.

# License

This project is open source under the MIT Expat license. See the [LICENSE](./LICENSE) file for details.
